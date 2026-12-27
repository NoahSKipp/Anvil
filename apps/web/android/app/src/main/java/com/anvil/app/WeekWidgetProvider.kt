package com.anvil.app

import android.content.Context
import android.graphics.Color
import android.widget.RemoteViews
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.TextStyle

/** A bar for every day trained this week. */
class WeekWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_week)
        val locale = WidgetDataStore.getLocale(context)
        val isDe = WidgetDataStore.isGerman(locale)
        val snap = WidgetDataStore.load(context)
        val today = LocalDate.now()

        val thisWeek = snap.weekStart == today.with(DayOfWeek.MONDAY).toString()
        val seconds = if (thisWeek) snap.weekSeconds else List(7) { 0 }
        val workouts = if (thisWeek) snap.weekWorkouts else 0
        val longest = maxOf(seconds.maxOrNull() ?: 0, 1)

        views.setTextViewText(R.id.week_eyebrow, if (isDe) "Diese Woche" else "This week")
        views.setTextViewText(R.id.week_count, workouts.toString())
        views.setTextViewText(R.id.week_count_label, WidgetDataStore.workoutsLabel(workouts, isDe))
        views.setTextViewText(R.id.week_time, WidgetDataStore.formatDurationShort(seconds.sum()))
        views.setTextViewText(R.id.week_time_label, if (isDe) "Dauer" else "duration")
        views.setTextViewText(R.id.week_streak, snap.streakDays.toString())
        views.setTextViewText(R.id.week_streak_label, if (isDe) (if (snap.streakDays == 1) "Tag Serie" else "Tage Serie") else "day streak")

        for (i in 0 until 7) {
            val day = DayOfWeek.of(i + 1)
            // Short sessions stay visible: a trained day fills at least a quarter
            val level = if (seconds[i] <= 0) 0 else 2500 + (7500L * seconds[i] / longest).toInt()
            views.setInt(BARS[i], "setImageLevel", level)
            views.setTextViewText(DAYS[i], day.getDisplayName(TextStyle.NARROW_STANDALONE, locale).uppercase(locale))
            views.setTextColor(DAYS[i], Color.parseColor(if (day == today.dayOfWeek) "#FF6A3D" else "#A9B2B4"))
        }

        views.setOnClickPendingIntent(
            R.id.widget_week_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_WORKOUT, 5001)
        )
        return views
    }

    private companion object {
        val BARS = intArrayOf(R.id.week_bar_0, R.id.week_bar_1, R.id.week_bar_2, R.id.week_bar_3, R.id.week_bar_4, R.id.week_bar_5, R.id.week_bar_6)
        val DAYS = intArrayOf(R.id.week_day_0, R.id.week_day_1, R.id.week_day_2, R.id.week_day_3, R.id.week_day_4, R.id.week_day_5, R.id.week_day_6)
    }
}
