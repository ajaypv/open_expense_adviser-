package com.expensetracker.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * How the web app talks to auto-log (src/autolog/native.ts): ask how things stand, say which apps to read, open the phone's own
 * screens where the person gives or takes away Notification access, and take what the reader has kept. It has no way to read
 * notifications itself; it only hands over the queue the reader (AutoLogListenerService) filled.
 */
@CapacitorPlugin(name = "AutoLog")
public class AutoLogBridgePlugin extends Plugin {
    /** The plugin while the app is open, so the reader can say "something new" without a timer. */
    private static volatile AutoLogBridgePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
    }

    /** Called by the reader after it queued something. Does nothing when the app is not open; the app looks when it next is. */
    static void notifyQueued() {
        AutoLogBridgePlugin plugin = instance;
        if (plugin != null) plugin.notifyListeners("queued", new JSObject());
    }

    private ComponentName reader() {
        return new ComponentName(getContext(), AutoLogListenerService.class);
    }

    /**
     * Whether this build can read notifications at all: the reader has to be declared in the manifest. It is left out of builds made
     * with -PautoLog=false (see docs/AUTO_LOG.md, "Play Protect"), and the app then does not offer the feature.
     */
    private boolean supported() {
        return why() == null;
    }

    /** Null when the reader is in this build; otherwise, in plain words, why not. */
    private String why() {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        try {
            pm.getServiceInfo(reader(), PackageManager.MATCH_DISABLED_COMPONENTS);
            return null;
        } catch (PackageManager.NameNotFoundException e) {
            // Fall through to the broader question below, so a naming difference cannot hide a reader that is there.
        } catch (RuntimeException e) {
            return "The phone would not say: " + e.getMessage();
        }
        try {
            Intent probe = new Intent("android.service.notification.NotificationListenerService").setPackage(context.getPackageName());
            if (!pm.queryIntentServices(probe, 0).isEmpty()) return null;
        } catch (RuntimeException ignored) {
            // Treated as not found.
        }
        return "No notification reader is declared in this copy (package " + context.getPackageName() + ", looked for " + reader().getClassName() + ").";
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        String why = why();
        boolean supported = why == null;
        JSObject out = new JSObject();
        out.put("supported", supported);
        if (why != null) out.put("why", why);
        out.put("access", supported && NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName()));
        out.put("connected", AutoLogListenerService.connected);
        out.put("enabled", AutoLogQueue.enabled(context));
        out.put("waiting", AutoLogQueue.count(context));
        call.resolve(out);
    }

    /** `enabled` and `packages` (a list of { package, sms }): the person's switch and the only apps that are read. */
    @PluginMethod
    public void configure(PluginCall call) {
        JSArray packages = call.getArray("packages");
        Boolean enabled = call.getBoolean("enabled");
        if (packages == null || enabled == null) {
            call.reject("enabled and packages are needed");
            return;
        }
        // `place` is new: an older copy of the web app does not send it, which means no location.
        AutoLogQueue.configure(getContext(), enabled, packages, Boolean.TRUE.equals(call.getBoolean("place", false)));
        call.resolve();
    }

    /**
     * The phone's Notification access screen. On Android 11 and later it goes straight to this app's own page there; before that, or
     * if that page cannot be opened, to the list of apps.
     */
    @PluginMethod
    public void openAccessSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent detail = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, reader().flattenToString());
            if (start(detail)) {
                call.resolve();
                return;
            }
        }
        if (start(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))) call.resolve();
        else call.reject("Could not open Settings");
    }

    /** This app's App info page: where Android 13 and later offer "Allow restricted settings" for an app not installed from the Play Store. */
    @PluginMethod
    public void openAppInfo(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        if (start(intent)) call.resolve();
        else call.reject("Could not open Settings");
    }

    private boolean start(Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** The kept copies, which are forgotten here as they are handed over. */
    @PluginMethod
    public void take(PluginCall call) {
        try {
            JSONArray taken = AutoLogQueue.take(getContext());
            JSObject out = new JSObject();
            out.put("items", new JSArray(taken.toString()));
            call.resolve(out);
        } catch (JSONException e) {
            call.reject("Could not read what was waiting");
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        AutoLogQueue.clear(getContext());
        call.resolve();
    }

    /**
     * Asks Android to start the reader again if the phone stopped it. Only done when the person has given access and wants it on,
     * and the reader is not running (requestRebind is the call the platform documents as safe in that state).
     */
    @PluginMethod
    public void reconnect(PluginCall call) {
        Context context = getContext();
        boolean access = NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName());
        if (supported() && access && AutoLogQueue.enabled(context) && !AutoLogListenerService.connected) {
            try {
                NotificationListenerService.requestRebind(reader());
            } catch (RuntimeException ignored) {
                // The phone would not; it is tried again the next time the app is opened.
            }
        }
        call.resolve();
    }
}
