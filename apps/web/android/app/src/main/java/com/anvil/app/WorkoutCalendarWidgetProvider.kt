package com.anvil.app

import android.content.Context
import android.graphics.Color
import android.view.View
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.format.TextStyle

class WorkoutCalendarWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_workout_calendar)
        val locale = WidgetDataStore.getLocale(context)
        val isDe = WidgetDataStore.isGerman(locale)
        val snap = WidgetDataStore.load(context)

        val today = LocalDate.now()
        val firstOfMonth = today.withDayOfMonth(1)
        val firstDayOffset = firstOfMonth.dayOfWeek.value - 1 // Mon=0 .. Sun=6
        val daysInMonth = today.lengthOfMonth()

        val sameMonth = snap.calYear == today.year && snap.calMonth == today.monthValue
        val activeDays = if (sameMonth) snap.calWorkoutDays else emptySet()
        val workoutCount = if (sameMonth) snap.calWorkoutCount else 0
        val durationSec = if (sameMonth) snap.calDurationSeconds else 0
        val volumeKg = if (sameMonth) snap.calVolumeKg else 0.0

        val monthTitle = today.month
            .getDisplayName(TextStyle.FULL_STANDALONE, locale)
            .replaceFirstChar { if (it.isLowerCase()) it.titlecase(locale) else it.toString() }
        views.setTextViewText(R.id.cal_month_title, monthTitle)

        val colorOnAccent = Color.parseColor("#1B2023")
        val colorDay = Color.parseColor("#929DA0")
        val colorToday = Color.parseColor("#FF6A3D")

        for (cellIdx in 0 until 42) {
            val cellId = CELL_IDS[cellIdx]
            val day = cellIdx - firstDayOffset + 1
            if (day < 1 || day > daysInMonth) {
                views.setTextViewText(cellId, "")
                views.setInt(cellId, "setBackgroundResource", 0)
            } else {
                views.setTextViewText(cellId, day.toString())
                if (activeDays.contains(day)) {
                    views.setInt(cellId, "setBackgroundResource", R.drawable.widget_day_trained)
                    views.setTextColor(cellId, colorOnAccent)
                } else {
                    // Days that are over get a dark block, the rest of the month stays open
                    val block = when {
                        day == today.dayOfMonth -> R.drawable.widget_day_today
                        day < today.dayOfMonth -> R.drawable.widget_day_past
                        else -> 0
                    }
                    views.setInt(cellId, "setBackgroundResource", block)
                    views.setTextColor(cellId, if (day == today.dayOfMonth) colorToday else colorDay)
                }
            }
        }

        val needsSixthRow = firstDayOffset + daysInMonth > 35
        views.setViewVisibility(R.id.cal_row_5, if (needsSixthRow) View.VISIBLE else View.GONE)

        views.setTextViewText(R.id.cal_stat_workouts_val, workoutCount.toString())
        views.setTextViewText(R.id.cal_stat_workouts_label, WidgetDataStore.workoutsLabel(workoutCount, isDe))

        views.setTextViewText(
            R.id.cal_stat_duration_val,
            WidgetDataStore.formatDurationShort(durationSec)
        )

        views.setTextViewText(
            R.id.cal_stat_volume_val,
            WidgetDataStore.formatVolumeLocalized(volumeKg, snap.weightUnit, locale)
        )

        views.setTextViewText(R.id.cal_stat_duration_label, if (isDe) "Dauer" else "duration")
        views.setTextViewText(R.id.cal_stat_volume_label, if (isDe) "Volumen" else "volume")

        views.setOnClickPendingIntent(
            R.id.widget_calendar_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_WORKOUT, 1001)
        )

        return views
    }

    private companion object {
        val CELL_IDS = intArrayOf(
            R.id.cal_cell_0, R.id.cal_cell_1, R.id.cal_cell_2, R.id.cal_cell_3, R.id.cal_cell_4, R.id.cal_cell_5, R.id.cal_cell_6,
            R.id.cal_cell_7, R.id.cal_cell_8, R.id.cal_cell_9, R.id.cal_cell_10, R.id.cal_cell_11, R.id.cal_cell_12, R.id.cal_cell_13,
            R.id.cal_cell_14, R.id.cal_cell_15, R.id.cal_cell_16, R.id.cal_cell_17, R.id.cal_cell_18, R.id.cal_cell_19, R.id.cal_cell_20,
            R.id.cal_cell_21, R.id.cal_cell_22, R.id.cal_cell_23, R.id.cal_cell_24, R.id.cal_cell_25, R.id.cal_cell_26, R.id.cal_cell_27,
            R.id.cal_cell_28, R.id.cal_cell_29, R.id.cal_cell_30, R.id.cal_cell_31, R.id.cal_cell_32, R.id.cal_cell_33, R.id.cal_cell_34,
            R.id.cal_cell_35, R.id.cal_cell_36, R.id.cal_cell_37, R.id.cal_cell_38, R.id.cal_cell_39, R.id.cal_cell_40, R.id.cal_cell_41
        )
    }
}
