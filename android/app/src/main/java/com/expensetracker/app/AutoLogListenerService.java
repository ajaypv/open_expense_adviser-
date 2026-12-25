package com.expensetracker.app;

import android.app.Notification;
import android.content.ComponentName;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONObject;

/**
 * Auto-log's reader of notifications. It is the only part of the app that sees other apps' notifications, so it is kept short.
 *
 * What it does, in order, for every notification the phone posts:
 *  1. Does nothing unless the person has switched auto-log on in the app.
 *  2. Does nothing unless the notification is from an app on the allow-list the app handed over (src/autolog/senders.ts).
 *  3. Skips group summaries and ongoing notifications (music players, downloads).
 *  4. Takes its title and text and asks AutoLogFilter whether it is a money alert at all; if not it is forgotten here and now.
 *  5. Keeps a short, minimised copy in AutoLogQueue for the web app to read, and tells the app if it is open. If the person has
 *     switched on "Record location", it first takes one look at where the phone is (AutoLogPlace): once, not a running watch.
 * It does not read other fields, does not use the network, does not start anything, does not post or change any notification,
 * and does not keep the original. The copy is deleted as soon as the app takes it.
 *
 * Android runs this service in the app's own process once the person has given "Notification access" (and not before; a sideloaded
 * app may first need "Allow restricted settings" in App info on Android 13 and later). The phone can stop it to save battery; it
 * then calls onListenerDisconnected, where the service asks to be started again.
 */
public class AutoLogListenerService extends NotificationListenerService {
    /** Whether Android is running the reader at this moment. Shown in Settings so a stopped reader can be spotted. */
    static volatile boolean connected = false;

    @Override
    public void onListenerConnected() {
        // Only from here may the notifications be asked for. What is still in the shade is read once; anything already handled is
        // recognised by AutoLogQueue and skipped, so this fills a gap after the phone had stopped the reader and does not repeat.
        connected = true;
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active != null) for (StatusBarNotification sbn : active) handle(sbn);
        } catch (RuntimeException ignored) {
            // The phone would not say. New notifications are still read as they come.
        }
    }

    @Override
    public void onListenerDisconnected() {
        connected = false;
        // The phone stopped the reader (battery saving, an update). If the person still wants it, ask to be bound again; the call
        // does nothing when the person has taken the access away.
        if (AutoLogQueue.enabled(this)) requestRebind(new ComponentName(this, AutoLogListenerService.class));
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        handle(sbn);
    }

    private void handle(StatusBarNotification sbn) {
        try {
            if (sbn == null || !AutoLogQueue.enabled(this)) return;
            String packageName = sbn.getPackageName();
            if (packageName == null || packageName.equals(getPackageName())) return;

            JSONObject app = AutoLogQueue.allowed(this, packageName);
            if (app == null) return; // not an app on the allow-list: not looked at

            Notification notification = sbn.getNotification();
            if (notification == null || notification.extras == null) return;
            if ((notification.flags & (Notification.FLAG_GROUP_SUMMARY | Notification.FLAG_ONGOING_EVENT)) != 0) return;

            Bundle extras = notification.extras;
            CharSequence titleChars = extras.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence bigChars = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
            CharSequence textChars = bigChars != null ? bigChars : extras.getCharSequence(Notification.EXTRA_TEXT);
            String title = AutoLogFilter.minimise(titleChars == null ? "" : titleChars.toString(), AutoLogFilter.MAX_TITLE);
            String text = AutoLogFilter.minimise(textChars == null ? "" : textChars.toString(), AutoLogFilter.MAX_TEXT);

            if (!AutoLogFilter.keep(title, text, app.optBoolean("sms"))) return; // not a money alert: forgotten

            long now = System.currentTimeMillis();
            long posted = sbn.getPostTime();
            if (!AutoLogQueue.add(this, packageName, sbn.getKey(), title, text, posted, now)) return;
            if (AutoLogQueue.placeEnabled(this)) {
                // One look at where the phone is, right now, only because a payment alert has just come in. Then the app is told.
                AutoLogPlace.once(this, place -> {
                    if (place != null) AutoLogQueue.setPlace(this, packageName, posted, place);
                    AutoLogBridgePlugin.notifyQueued();
                });
            } else {
                AutoLogBridgePlugin.notifyQueued();
            }
        } catch (RuntimeException ignored) {
            // Whatever this notification was, it must never take the reader down.
        }
    }
}
