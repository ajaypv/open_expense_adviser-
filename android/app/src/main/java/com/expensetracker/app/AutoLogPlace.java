package com.expensetracker.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Where a payment happened, found only at the moment its alert arrives. One look, never a running watch: it asks the phone for one
 * position, waits a few seconds, and lets go. It does nothing unless the person has switched "Record location" on in the app and has
 * already given the app location permission (it never asks, and it never uses "all the time" access). The position stays in the app's
 * own private queue with the alert and goes nowhere else. If the phone has no position to give, the payment is simply logged without one.
 */
final class AutoLogPlace {
    interface Done {
        void done(JSONObject place);
    }

    /** How long to wait for a fresh position before using a recent one, or none. */
    private static final long WAIT_MS = 8_000L;
    /** A position the phone already had is used only if it is this recent. */
    private static final long RECENT_MS = 5 * 60 * 1000L;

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
        Handler handler = new Handler(Looper.getMainLooper());
        CancellationSignal cancel = new CancellationSignal();
        LocationListener[] listener = new LocationListener[1];

        final Done finishWith = place -> {
            if (!finished.compareAndSet(false, true)) return;
            cancel.cancel();
            if (listener[0] != null) {
                try {
                    lm.removeUpdates(listener[0]);
                } catch (RuntimeException ignored) {
                    // already gone
                }
            }
            done.done(place);
        };

        try {
            String provider = fine && lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER
                : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
            if (provider == null) {
                finishWith.done(recent(lm));
                return;
            }
            handler.postDelayed(() -> finishWith.done(recent(lm)), WAIT_MS);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                lm.getCurrentLocation(provider, cancel, app.getMainExecutor(), location -> finishWith.done(location != null ? toPlace(location) : recent(lm)));
            } else {
                listener[0] = new LocationListener() {
                    @Override
                    public void onLocationChanged(Location location) {
                        finishWith.done(toPlace(location));
                    }

                    @Override
                    public void onStatusChanged(String provider, int status, android.os.Bundle extras) {}

                    @Override
                    public void onProviderEnabled(String provider) {}

                    @Override
                    public void onProviderDisabled(String provider) {}
                };
                lm.requestSingleUpdate(provider, listener[0], Looper.getMainLooper());
            }
        } catch (RuntimeException e) {
            finishWith.done(recent(lm));
        }
    }

    /** The newest position the phone already had, if it is recent enough; null otherwise. Does not start any location work. */
    private static JSONObject recent(LocationManager lm) {
        Location best = null;
        try {
            for (String p : new String[] {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && System.currentTimeMillis() - l.getTime() <= RECENT_MS && (best == null || l.getTime() > best.getTime())) best = l;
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
