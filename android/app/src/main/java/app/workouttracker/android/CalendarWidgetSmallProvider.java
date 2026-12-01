package app.workouttracker.android;

/** 2x2 version of the calendar widget: month name, day numbers and workout days only. */
public class CalendarWidgetSmallProvider extends CalendarWidgetProvider {
    @Override
    protected boolean compact() { return true; }
}
