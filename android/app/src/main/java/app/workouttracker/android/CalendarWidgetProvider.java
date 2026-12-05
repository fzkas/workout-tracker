package app.workouttracker.android;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Bundle;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.time.temporal.TemporalAdjusters;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Home-screen widget: this month's calendar with workout days in accent, plus a streak line.
 * Reads the same workouts.json the app writes (files/workouts.json) and draws the calendar as a bitmap.
 */
public class CalendarWidgetProvider extends AppWidgetProvider {

    /** Redraw every placed widget (called by the app after it saves, via WidgetBridgePlugin). */
    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, CalendarWidgetProvider.class))) update(context, mgr, id, false);
        for (int id : mgr.getAppWidgetIds(new ComponentName(context, CalendarWidgetSmallProvider.class))) update(context, mgr, id, true);
    }

    /** The 2x2 subclass returns true: just month + numbers, no streak line. */
    protected boolean compact() { return false; }

    @Override
    public void onUpdate(Context context, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) update(context, mgr, id, compact());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager mgr, int id, Bundle newOptions) {
        update(context, mgr, id, compact());
    }

    static void update(Context context, AppWidgetManager mgr, int id, boolean compact) {
        Bundle o = mgr.getAppWidgetOptions(id);
        int defW = compact ? 140 : 280, defH = compact ? 150 : 300;
        int wDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, defW);
        int hDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, defH);
        if (wDp <= 0) wDp = defW;
        if (hDp <= 0) hDp = defH;

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_calendar);
        // both themes are drawn; layout/ vs layout-night/ decides which one the launcher shows,
        // so the widget follows the phone's light/dark switch without needing a redraw
        Map<LocalDate, Integer> days = workoutDays(context);
        views.setImageViewBitmap(R.id.widget_image_light, render(context, days, wDp, hDp, false, compact));
        views.setImageViewBitmap(R.id.widget_image_dark, render(context, days, wDp, hDp, true, compact));

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pi);

        mgr.updateAppWidget(id, views);
    }

    /* ------------------------------------------------------------------ data */

    /** Workout count per day, from files/workouts.json. Missing/unreadable file = no workouts. */
    static Map<LocalDate, Integer> workoutDays(Context context) {
        Map<LocalDate, Integer> days = new HashMap<>();
        try {
            File f = new File(context.getFilesDir(), "workouts.json");
            if (!f.exists()) return days;
            String text = new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
            JSONArray sessions = new JSONObject(text).optJSONArray("sessions");
            if (sessions == null) return days;
            ZoneId zone = ZoneId.systemDefault();
            for (int i = 0; i < sessions.length(); i++) {
                JSONObject s = sessions.optJSONObject(i);
                if (s == null || !s.has("start")) continue;
                LocalDate d = Instant.ofEpochMilli(s.optLong("start")).atZone(zone).toLocalDate();
                days.merge(d, 1, Integer::sum);
            }
        } catch (Exception e) {
            android.util.Log.w("WorkoutWidget", "Could not read workouts.json", e);
        }
        return days;
    }

    static LocalDate weekStart(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    /** Weeks in a row with at least one workout (same rule as the app's dashboard). */
    static int weekStreak(Map<LocalDate, Integer> days, LocalDate today) {
        Set<LocalDate> weeks = new HashSet<>();
        for (LocalDate d : days.keySet()) weeks.add(weekStart(d));
        LocalDate w = weekStart(today);
        if (!weeks.contains(w)) w = w.minusWeeks(1);
        int n = 0;
        while (weeks.contains(w)) { n++; w = w.minusWeeks(1); }
        return n;
    }

    /* --------------------------------------------------------------- drawing */

    static Bitmap render(Context context, Map<LocalDate, Integer> days, int wDp, int hDp, boolean night, boolean compact) {
        float density = context.getResources().getDisplayMetrics().density;
        // keep the bitmap well under the RemoteViews memory limit
        float scale = density;
        if (wDp * hDp * scale * scale > 900_000f) scale = (float) Math.sqrt(900_000f / (wDp * hDp));
        final float s = scale;
        int W = Math.round(wDp * s), H = Math.round(hDp * s);

        // same palette as the app (css/styles.css): neutral graphite / off-white with one blue accent
        int bg = night ? 0xF0141417 : 0xF5FFFFFF;
        int text = night ? 0xFFEDEDF0 : 0xFF111114;
        int muted = night ? 0xFF8A8A94 : 0xFF868692;
        int cell = night ? 0xFF1B1B1F : 0xFFF1F1F4;
        int accent = night ? 0xFF4A86F7 : 0xFF2F6BED;
        int accentStrong = night ? 0xFF86ADFF : 0xFF1F55C9;
        int onAccent = 0xFFFFFFFF;

        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        p.setColor(bg);
        float corner = (compact ? 18 : 22) * s;
        c.drawRoundRect(new RectF(0, 0, W, H), corner, corner, p);

        LocalDate today = LocalDate.now();
        LocalDate first = today.withDayOfMonth(1);
        int monthDays = today.lengthOfMonth();

        float pad = (compact ? 9 : 14) * s;
        // header: month name + training days this month
        int trained = 0;
        for (LocalDate d : days.keySet()) if (d.getYear() == today.getYear() && d.getMonth() == today.getMonth()) trained++;
        p.setTypeface(bold);
        p.setColor(text);
        p.setTextSize((compact ? 12 : 16) * s);
        String title = today.getMonth().getDisplayName(TextStyle.FULL, Locale.getDefault()) + (compact ? "" : " " + today.getYear());
        title = title.substring(0, 1).toUpperCase(Locale.getDefault()) + title.substring(1);
        float headerBase = pad + (compact ? 11 : 15) * s;
        c.drawText(title, compact ? pad + 2 * s : pad, headerBase, p);
        p.setTypeface(Typeface.DEFAULT);
        float footerH = 0;
        if (!compact) {
        p.setColor(muted);
        p.setTextSize(12 * s);
        p.setTextAlign(Paint.Align.RIGHT);
        c.drawText(trained + (trained == 1 ? " day" : " days"), W - pad, headerBase, p);

        // footer: streak line
        int streak = weekStreak(days, today);
        int thisWeek = 0;
        LocalDate ws = weekStart(today);
        for (Map.Entry<LocalDate, Integer> e : days.entrySet())
            if (!e.getKey().isBefore(ws) && e.getKey().isBefore(ws.plusDays(7))) thisWeek += e.getValue();
        String streakText = streak > 0
                ? "🔥 " + streak + "-week streak"
                : "Start a streak this week";
        String weekText = thisWeek + (thisWeek == 1 ? " workout" : " workouts") + " this week";
        footerH = 30 * s;
        float footerBase = H - pad - 6 * s;
        p.setTextAlign(Paint.Align.LEFT);
        p.setTypeface(bold);
        p.setTextSize(13 * s);
        p.setColor(streak > 0 ? accentStrong : muted);
        c.drawText(streakText, pad, footerBase, p);
        p.setTypeface(Typeface.DEFAULT);
        p.setColor(muted);
        p.setTextSize(12 * s);
        p.setTextAlign(Paint.Align.RIGHT);
        c.drawText(weekText, W - pad, footerBase, p);
        }

        // grid
        int lead = first.getDayOfWeek().getValue() - 1; // Monday = 0
        int rows = (int) Math.ceil((lead + monthDays) / 7.0);
        float labelsTop = headerBase + (compact ? 3 : 10) * s;
        float labelsH = (compact ? 12 : 18) * s;
        float gridTop = labelsTop + labelsH;
        float gridBottom = H - pad - footerH;
        float gap = (compact ? 2 : 4) * s;
        float cellW = (W - 2 * pad - 6 * gap) / 7f;
        // cells stretch to fill tall widgets (up to 1.35x as tall as wide); any leftover space centres the grid
        float cellH = Math.min(cellW * (compact ? 1.7f : 1.35f), (gridBottom - gridTop - (rows - 1) * gap) / rows);
        if (cellH < 8 * s) cellH = 8 * s;
        float gridW = 7 * cellW + 6 * gap;
        float left = (W - gridW) / 2f;
        float spare = gridBottom - gridTop - (rows * cellH + (rows - 1) * gap);
        if (spare > 0) gridTop += spare / 2f;

        String[] labels = {"M", "T", "W", "T", "F", "S", "S"};
        p.setTextAlign(Paint.Align.CENTER);
        p.setTextSize((compact ? 8 : 11) * s);
        p.setColor(muted);
        for (int i = 0; i < 7; i++) c.drawText(labels[i], left + i * (cellW + gap) + cellW / 2f, labelsTop + (compact ? 9 : 13) * s, p);

        float radius = Math.min(cellW, cellH) * 0.28f;
        float numSize = compact ? Math.min(9.5f * s, cellH * 0.58f) : Math.min(13 * s, cellH * 0.45f);
        // trailing days of the previous month, faded (so this week is complete)
        for (int i = 0; i < lead; i++) {
            LocalDate d = first.minusDays(lead - i);
            float x = left + i * (cellW + gap), y = gridTop;
            RectF rect = new RectF(x, y, x + cellW, y + cellH);
            Integer count = days.get(d);
            boolean done = count != null && count > 0;
            p.setStyle(Paint.Style.FILL);
            p.setColor(done ? accent : cell);
            p.setAlpha(done ? 110 : 90);
            c.drawRoundRect(rect, radius, radius, p);
            p.setAlpha(255);
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize(numSize);
            p.setColor(done ? onAccent : muted);
            p.setAlpha(150);
            Paint.FontMetrics fm = p.getFontMetrics();
            c.drawText(String.valueOf(d.getDayOfMonth()), rect.centerX(), rect.centerY() - (fm.ascent + fm.descent) / 2f, p);
            p.setAlpha(255);
        }
        for (int day = 1; day <= monthDays; day++) {
            int idx = lead + day - 1;
            int r = idx / 7, col = idx % 7;
            float x = left + col * (cellW + gap), y = gridTop + r * (cellH + gap);
            RectF rect = new RectF(x, y, x + cellW, y + cellH);
            LocalDate d = first.withDayOfMonth(day);
            Integer count = days.get(d);
            boolean done = count != null && count > 0;
            p.setStyle(Paint.Style.FILL);
            p.setColor(done ? (count > 1 ? accentStrong : accent) : cell);
            c.drawRoundRect(rect, radius, radius, p);
            if (d.equals(today)) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth((compact ? 1.5f : 2f) * s);
                p.setColor(done ? onAccent : text);
                RectF inset = new RectF(rect.left + s, rect.top + s, rect.right - s, rect.bottom - s);
                c.drawRoundRect(inset, radius, radius, p);
                p.setStyle(Paint.Style.FILL);
            }
            p.setTypeface(done || d.equals(today) ? bold : Typeface.DEFAULT);
            p.setTextSize(numSize);
            p.setColor(done ? onAccent : (d.isAfter(today) ? muted : text));
            Paint.FontMetrics fm = p.getFontMetrics();
            c.drawText(String.valueOf(day), rect.centerX(), rect.centerY() - (fm.ascent + fm.descent) / 2f, p);
        }
        return bmp;
    }
}
