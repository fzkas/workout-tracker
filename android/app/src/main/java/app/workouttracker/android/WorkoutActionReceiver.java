package app.workouttracker.android;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives taps on the workout notification's buttons and hands them to the web app. */
public class WorkoutActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getStringExtra("action");
        if (action != null) WorkoutNotificationPlugin.onAction(context, action);
    }
}
