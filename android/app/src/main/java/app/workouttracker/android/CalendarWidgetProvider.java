package app.workouttracker.android;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.RadialGradient;
import android.graphics.Shader;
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

        int text = night ? 0xFFF1F2F6 : 0xFF0F1118;
        int muted = night ? 0xFFCDD1DF : 0xFF474D63;
        int blue = night ? 0xFF9DC2FF : 0xFF174EBB;
        int accent = night ? 0xFF4A86F7 : 0xFF2F6BED;
        int strong = night ? 0xFF97BCFF : 0xFF1746A6;

        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        drawGlass(c, p, W, H, s, night, compact);

        LocalDate today = LocalDate.now();
        LocalDate first = today.withDayOfMonth(1);
        int lead = first.getDayOfWeek().getValue() - 1;
        int rows = (lead + today.lengthOfMonth() + 6) / 7;
        boolean shortPanel = hDp < (compact ? 135 : 235);
        float pad = (compact ? (shortPanel ? 6 : 9) : (shortPanel ? 11 : 16)) * s;
        float width = W - 2 * pad;
        float header = (compact ? (shortPanel ? 12 : 15) : (shortPanel ? 20 : 24)) * s;
        float titleWidth = width;
        float bottom = H - pad;

        if (!compact) {
            int trained = 0, thisWeek = 0;
            LocalDate ws = weekStart(today);
            for (Map.Entry<LocalDate, Integer> entry : days.entrySet()) {
                LocalDate d = entry.getKey();
                if (d.withDayOfMonth(1).equals(first)) trained++;
                if (!d.isBefore(ws) && d.isBefore(ws.plusDays(7))) thisWeek += entry.getValue();
            }

            String count = trained + (trained == 1 ? " day" : " days");
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextSize((shortPanel ? 10 : 12) * s);
            float pill = p.measureText(count) + 18 * s;
            p.setColor(night ? 0x354A86F7 : 0x212F6BED);
            c.drawRoundRect(W - pad - pill, pad, W - pad, pad + header, header / 2, header / 2, p);
            p.setColor(blue);
            p.setTextAlign(Paint.Align.CENTER);
            label(c, p, count, W - pad - pill / 2, pad + header / 2);
            titleWidth -= pill + 8 * s;

            int streak = weekStreak(days, today);
            String streakText = streak > 0 ? streak + "-week streak" : "Start a streak";
            String weekText = thisWeek + (thisWeek == 1 ? " workout" : " workouts") + " this week";
            p.setTextSize((shortPanel ? 10 : 12) * s);
            float streakWidth = p.measureText(streakText);
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize((shortPanel ? 10 : 11) * s);
            if (shortPanel && streakWidth + 12 * s + p.measureText(weekText) > width) {
                weekText = thisWeek + " this week";
            }
            boolean stack = streakWidth + 12 * s + p.measureText(weekText) > width;
            float footerY = bottom - 7 * s;
            p.setColor(muted);
            p.setTextAlign(stack ? Paint.Align.CENTER : Paint.Align.RIGHT);
            label(c, p, weekText, stack ? W / 2f : W - pad, footerY);
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextSize((shortPanel ? 10 : 12) * s);
            p.setColor(blue);
            p.setTextAlign(stack ? Paint.Align.CENTER : Paint.Align.LEFT);
            label(c, p, streakText, stack ? W / 2f : pad, footerY - (stack ? 14 * s : 0));
            bottom -= (stack ? 34 : shortPanel ? 17 : 23) * s;
            p.setColor(night ? 0x30FFFFFF : 0x241E2850);
            p.setStrokeWidth(s);
            c.drawLine(pad, bottom, W - pad, bottom, p);
            bottom -= 4 * s;
        }

        Locale locale = Locale.getDefault();
        String title = today.getMonth().getDisplayName(TextStyle.FULL, locale) + (compact ? "" : " " + today.getYear());
        title = title.substring(0, 1).toUpperCase(locale) + title.substring(1);
        p.setColor(text);
        p.setTextAlign(compact ? Paint.Align.CENTER : Paint.Align.LEFT);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize((compact ? (shortPanel ? 11 : 13) : (shortPanel ? 15 : 19)) * s);
        if (p.measureText(title) > titleWidth) p.setTextSize(p.getTextSize() * titleWidth / p.measureText(title));
        label(c, p, title, compact ? W / 2f : pad, pad + header / 2);

        float top = pad + header + (shortPanel ? 1 : compact ? 2 : 7) * s;
        float labelsH = (shortPanel ? (compact ? 10 : 14) : (compact ? 12 : 18)) * s;
        float col = width / 7;
        float row = Math.min(col * 1.6f, (bottom - top - labelsH) / rows);
        top += (bottom - top - labelsH - rows * row) / 2;
        String[] labels = {"M", "T", "W", "T", "F", "S", "S"};
        p.setTextAlign(Paint.Align.CENTER);
        p.setTextSize((compact ? 8 : 10) * s);
        p.setColor(muted);
        for (int i = 0; i < 7; i++) label(c, p, labels[i], pad + (i + .5f) * col, top + labelsH / 2);

        float size = Math.min(col, row);
        float radius = size * .46f;
        p.setTextSize(Math.min((compact ? 10 : 14) * s, size * .48f));
        for (int i = 0; i < lead + today.lengthOfMonth(); i++) {
            LocalDate d = first.plusDays(i - lead);
            float x = pad + (i % 7 + .5f) * col;
            float y = top + labelsH + (i / 7 + .5f) * row;
            int count = days.getOrDefault(d, 0);
            boolean current = d.equals(today);
            if (count > 0) {
                p.setColor(count > 1 ? strong : accent);
                if (i < lead) p.setAlpha(110);
                c.drawCircle(x, y, radius, p);
            }
            if (current) {
                p.setStyle(Paint.Style.STROKE);
                float stroke = Math.min(1.6f * s, size * .08f);
                p.setStrokeWidth(stroke);
                p.setColor(count > 0 ? 0xFFFFFFFF : blue);
                c.drawCircle(x, y, radius - stroke / 2, p);
                p.setStyle(Paint.Style.FILL);
            }
            p.setTypeface(count > 0 || current ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
            p.setColor(count > 0 ? (night ? 0xFF07132C : 0xFFFFFFFF)
                    : current ? blue : d.isAfter(today) ? muted : text);
            if (i < lead) p.setColor(muted);
            label(c, p, String.valueOf(d.getDayOfMonth()), x, y);
        }
        return bmp;
    }

    private static void label(Canvas c, Paint p, String text, float x, float y) {
        c.drawText(text, x, y - (p.ascent() + p.descent()) / 2, p);
    }

    // RemoteViews can't sample the wallpaper. Tint the translucent sheet like css/glass.css
    // and draw the reflected light along the edge, all in the existing bitmap.
    private static void drawGlass(Canvas c, Paint p, float w, float h, float s, boolean night, boolean compact) {
        float corner = (compact ? 20 : 26) * s;
        RectF panel = new RectF(s, s, w - s, h - s);
        p.setColor(night ? 0xD9141520 : 0xDAF8F9FC);
        c.drawRoundRect(panel, corner, corner, p);
        p.setColor(0xFFFFFFFF);
        float reach = Math.min(w, h) * .78f;
        glow(c, p, panel, corner, 0, 0, reach, night ? 0x594575E8 : 0x555A87FF);
        glow(c, p, panel, corner, w, h * .12f, reach, night ? 0x42774EDD : 0x40A578FF);
        glow(c, p, panel, corner, 0, h, reach, night ? 0x302EAAC2 : 0x3546C8DC);
        glow(c, p, panel, corner, w, h, reach, night ? 0x32C34A86 : 0x38FF78B4);

        int[] rim = night ? new int[]{0xC0FFFFFF, 0x22FFFFFF, 0x55B1C6FF, 0x19FFFFFF, 0x90FFFFFF}
                          : new int[]{0xFFFFFFFF, 0x65FFFFFF, 0xBBB2C6FF, 0x55FFFFFF, 0xFFFFFFFF};
        p.setShader(new LinearGradient(0, 0, w, h, rim, null, Shader.TileMode.CLAMP));
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1.5f * s);
        c.drawRoundRect(panel, corner, corner, p);
        p.setStyle(Paint.Style.FILL);
        p.setShader(null);
    }

    private static void glow(Canvas c, Paint p, RectF panel, float corner, float x, float y, float radius, int color) {
        p.setShader(new RadialGradient(x, y, radius, color, color & 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawRoundRect(panel, corner, corner, p);
    }
}
