package com.expensetracker.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Auto-log's small private store, in the app's own storage (SharedPreferences, readable by no other app):
 *  - the person's switch and which apps to read, as the web app last set them;
 *  - the short, minimised copies of payment notifications waiting for the app to read, which are deleted when it takes them
 *    (and in any case after three days, and never more than 200);
 *  - a short memory of what was just seen, so the same alert posted twice is queued once.
 * Nothing here is ever sent anywhere. The web app takes the queue with take() and the queue is empty after that.
 */
final class AutoLogQueue {
    private static final String PREFS = "expense_autolog";
    private static final Object LOCK = new Object();

    private static final long KEEP_MS = 3L * 24 * 60 * 60 * 1000;
    private static final int MAX_QUEUE = 200;
    private static final int MAX_SEEN = 100;
    /** The same words from the same app within this long are one alert posted twice. */
    private static final long SAME_ALERT_MS = 60_000L;

    private AutoLogQueue() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray read(SharedPreferences prefs, String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    // ---- what the person chose ----------------------------------------------------------------------------------------

    /** `packages` is a list of { package, sms }: the only apps whose notifications are looked at. */
    static void configure(Context context, boolean enabled, JSONArray packages, boolean place) {
        synchronized (LOCK) {
            SharedPreferences.Editor edit = prefs(context).edit().putBoolean("enabled", enabled).putBoolean("place", place).putString("packages", packages.toString());
            // Switching it off forgets anything waiting, unread.
            if (!enabled) edit.remove("queue").remove("seen");
            edit.apply();
        }
    }

    /** Whether the person has switched on "Record location" in the app: then a payment alert also gets one look at where the phone is. */
    static boolean placeEnabled(Context context) {
        return prefs(context).getBoolean("place", false);
    }

    /** Adds where the phone was to the waiting copy of an alert, if it is still waiting (the app may have taken it already: then nothing). */
    static void setPlace(Context context, String packageName, long postedAt, JSONObject place) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray queue = read(prefs, "queue");
            try {
                for (int i = 0; i < queue.length(); i++) {
                    JSONObject item = queue.getJSONObject(i);
                    if (packageName.equals(item.optString("packageName")) && item.optLong("postedAt") == postedAt && !item.has("place")) {
                        item.put("place", place);
                        prefs.edit().putString("queue", queue.toString()).apply();
                        return;
                    }
                }
            } catch (JSONException ignored) {
                // the alert is kept without a place
            }
        }
    }

    static boolean enabled(Context context) {
        return prefs(context).getBoolean("enabled", false);
    }

    /** The entry for an app that may be read ({ package, sms }), or null for every other app. */
    static JSONObject allowed(Context context, String packageName) {
        JSONArray packages = read(prefs(context), "packages");
        for (int i = 0; i < packages.length(); i++) {
            JSONObject entry = packages.optJSONObject(i);
            if (entry != null && packageName.equals(entry.optString("package"))) return entry;
        }
        return null;
    }

    // ---- the queue -----------------------------------------------------------------------------------------------------

    /**
     * Keeps a notification for the app to read. Returns false (and keeps nothing) when it is one already seen: the exact same
     * post again (a restart of the reader hands over what is still in the shade), or the same words from the same app a moment
     * after (an app that posts an alert twice).
     */
    static boolean add(Context context, String packageName, String key, String title, String text, long postedAt, long now) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            String post = hash(packageName + "|" + key + "|" + postedAt);
            String words = hash(packageName + "|" + title + "|" + text);
            JSONArray oldSeen = read(prefs, "seen");
            JSONArray seen = new JSONArray();
            try {
                for (int i = 0; i < oldSeen.length(); i++) {
                    JSONObject s = oldSeen.getJSONObject(i);
                    if (post.equals(s.optString("post"))) return false;
                    if (words.equals(s.optString("words")) && Math.abs(postedAt - s.optLong("at")) < SAME_ALERT_MS) return false;
                    seen.put(s);
                }
                seen.put(new JSONObject().put("post", post).put("words", words).put("at", postedAt));
                while (seen.length() > MAX_SEEN) seen.remove(0);

                JSONArray oldQueue = read(prefs, "queue");
                JSONArray queue = new JSONArray();
                for (int i = 0; i < oldQueue.length(); i++) {
                    JSONObject item = oldQueue.getJSONObject(i);
                    if (now - item.optLong("queuedAt") <= KEEP_MS) queue.put(item);
                }
                queue.put(new JSONObject().put("packageName", packageName).put("title", title).put("text", text).put("postedAt", postedAt).put("queuedAt", now));
                while (queue.length() > MAX_QUEUE) queue.remove(0);
                prefs.edit().putString("queue", queue.toString()).putString("seen", seen.toString()).apply();
                return true;
            } catch (JSONException e) {
                return false;
            }
        }
    }

    static int count(Context context) {
        synchronized (LOCK) {
            return read(prefs(context), "queue").length();
        }
    }

    /** Hands over everything waiting, and leaves the queue empty: this is the only way a copy leaves the store. */
    static JSONArray take(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            JSONArray queue = read(prefs, "queue");
            prefs.edit().remove("queue").apply();
            return queue;
        }
    }

    static void clear(Context context) {
        synchronized (LOCK) {
            prefs(context).edit().remove("queue").remove("seen").apply();
        }
    }

    /** A short fingerprint, so the memory of what was seen holds no words. */
    private static String hash(String s) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder();
            for (int i = 0; i < 8; i++) out.append(String.format("%02x", digest[i]));
            return out.toString();
        } catch (NoSuchAlgorithmException e) {
            return Integer.toHexString(s.hashCode());
        }
    }
}
