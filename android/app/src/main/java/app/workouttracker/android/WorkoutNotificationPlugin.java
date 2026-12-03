package app.workouttracker.android;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ongoing "workout in progress" notification (lock screen + shade): current exercise and next set,
 * a live clock (rest countdown, or time since the workout started) and buttons to complete the set
 * or skip the rest without unlocking. Button taps are sent to the web app as "action" events.
 */
@CapacitorPlugin(name = "WorkoutNotification")
public class WorkoutNotificationPlugin extends Plugin {
    static final String CHANNEL = "workout";
    static final int ID = 7001;
    static final String PREFS = "workout_notification";
    private static WorkoutNotificationPlugin instance;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private JSObject last;

    @Override
    public void load() {
        instance = this;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Workout in progress", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Shows your current set and rest timer while a workout is running");
        ch.setShowBadge(false);
        getContext().getSystemService(NotificationManager.class).createNotificationChannel(ch);
        // a button tapped while the app process was starting up
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String pending = p.getString("pending", null);
        if (pending != null) {
            p.edit().remove("pending").apply();
            emit(pending);
        }
    }

    @PluginMethod
    public void show(PluginCall call) {
        last = call.getData();
        post(last);
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        last = null;
        handler.removeCallbacksAndMessages(null);
        NotificationManagerCompat.from(getContext()).cancel(ID);
        call.resolve();
    }

    private void post(JSObject d) {
        Context ctx = getContext();
        long now = System.currentTimeMillis();
        long restEnd = d.optLong("restEnd", 0);
        long startedAt = d.optLong("startedAt", now);
        boolean resting = restEnd > now;

        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent content = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_dumbbell)
            .setColor(0xFF22C55E)
            .setContentTitle(d.optString("title", "Workout"))
            .setContentText(d.optString("text", ""))
            .setSubText(resting ? "Resting" : d.optString("sub", ""))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(content)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setWhen(resting ? restEnd : startedAt);
        if (resting) b.setChronometerCountDown(true);
        if (d.optBoolean("canComplete", false)) b.addAction(0, "✓ Complete set", action(ctx, "complete", 1));
        if (resting) b.addAction(0, "Skip rest", action(ctx, "skipRest", 2));
        b.addAction(0, "Open", content);

        try {
            NotificationManagerCompat.from(ctx).notify(ID, b.build());
        } catch (SecurityException e) {
            // notifications not allowed; nothing to show
        }
        // when the rest ends, switch the clock back to elapsed time so it never counts below zero
        handler.removeCallbacksAndMessages(null);
        if (resting) {
            handler.postDelayed(() -> {
                if (last != null) {
                    last.put("restEnd", 0);
                    post(last);
                }
            }, restEnd - now + 300);
        }
    }

    private static PendingIntent action(Context ctx, String name, int code) {
        Intent i = new Intent(ctx, WorkoutActionReceiver.class).putExtra("action", name);
        return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void emit(String action) {
        JSObject o = new JSObject();
        o.put("action", action);
        notifyListeners("action", o, true);
    }

    /** Called by WorkoutActionReceiver for a notification button. */
    static void onAction(Context ctx, String action) {
        if (instance != null && instance.getBridge() != null) {
            instance.emit(action);
        } else {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("pending", action).apply();
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open != null) {
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(open);
            }
        }
    }
}
