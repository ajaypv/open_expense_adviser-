package com.expensetracker.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.CancellationTokenSource;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Where a payment happened, found only at the moment its alert arrives. One look, never a running watch: it asks the phone for one
 * position, waits a few seconds, and lets go. It does nothing unless the person has switched "Record location" on in the app and has
 * already given the app location permission (it never asks, and it never uses "all the time" access). The position stays in the app's
 * own private queue with the alert and goes nowhere else. If the phone has no position to give, the payment is simply logged without one.
 *
 * With the app closed, Android often refuses a fresh fix to an app that is not on screen. So the order is: a fresh fix (Google's fused
 * provider); failing that, the position the phone already had (the fused one, then the system's own), if it is recent enough to still be
 * where the payment was made.
 */
final class AutoLogPlace {
    interface Done {
        void done(JSONObject place);
    }

    /** How long to wait for a fresh position before using one the phone already had, or none. */
    private static final long WAIT_MS = 8_000L;
    /** A position the phone already had is used only if it is this recent: about the time it takes to leave a shop and walk off. */
    private static final long RECENT_MS = 20 * 60 * 1000L;

    private AutoLogPlace() {}

    static void once(Context context, Done done) {
        Context app = context.getApplicationContext();
        boolean fine = ContextCompat.checkSelfPermission(app, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ContextCompat.checkSelfPermission(app, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        LocationManager lm = (LocationManager) app.getSystemService(Context.LOCATION_SERVICE);
        if ((!fine && !coarse) || lm == null) {
            done.done(null);
            return;
        }
        AtomicBoolean finished = new AtomicBoolean(false);
        CancellationTokenSource cancel = new CancellationTokenSource();
        Done finishWith = place -> {
            if (!finished.compareAndSet(false, true)) return;
            cancel.cancel();
            done.done(place);
        };

        Handler handler = new Handler(Looper.getMainLooper());
        // Whatever happens, the alert is not held for long: after the wait, the position the phone already had is used, or none.
        handler.postDelayed(() -> fallback(app, lm, finishWith), WAIT_MS);
        try {
            FusedLocationProviderClient fused = LocationServices.getFusedLocationProviderClient(app);
            fused
                .getCurrentLocation(fine ? Priority.PRIORITY_BALANCED_POWER_ACCURACY : Priority.PRIORITY_LOW_POWER, cancel.getToken())
                .addOnSuccessListener(location -> {
                    if (location != null) finishWith.done(toPlace(location));
                    else fallback(app, lm, finishWith);
                })
                .addOnFailureListener(e -> fallback(app, lm, finishWith));
        } catch (RuntimeException e) {
            fallback(app, lm, finishWith);
        }
    }

    /** The position the phone already had, if it is recent: first the fused one, then the system's own. Does not start any location work. */
    private static void fallback(Context app, LocationManager lm, Done finishWith) {
        try {
            LocationServices.getFusedLocationProviderClient(app)
                .getLastLocation()
                .addOnSuccessListener(location -> finishWith.done(location != null && isRecent(location) ? toPlace(location) : recent(lm)))
                .addOnFailureListener(e -> finishWith.done(recent(lm)));
        } catch (RuntimeException e) {
            finishWith.done(recent(lm));
        }
    }

    private static boolean isRecent(Location l) {
        return System.currentTimeMillis() - l.getTime() <= RECENT_MS;
    }

    /** The newest position the system already had, if it is recent enough; null otherwise. */
    private static JSONObject recent(LocationManager lm) {
        Location best = null;
        try {
            for (String p : new String[] {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && isRecent(l) && (best == null || l.getTime() > best.getTime())) best = l;
            }
        } catch (RuntimeException ignored) {
            // no permission any more, or the phone would not say
        }
        return best == null ? null : toPlace(best);
    }

    /** { lat, lon, accuracyM }, rounded to about 11 metres like the app's own places (src/data/location.ts). */
    private static JSONObject toPlace(Location l) {
        try {
            return new JSONObject()
                .put("lat", Math.round(l.getLatitude() * 1e4) / 1e4)
                .put("lon", Math.round(l.getLongitude() * 1e4) / 1e4)
                .put("accuracyM", Math.round(l.getAccuracy()));
        } catch (JSONException e) {
            return null;
        }
    }
}
