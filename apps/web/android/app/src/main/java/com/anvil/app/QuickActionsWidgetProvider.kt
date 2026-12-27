package com.anvil.app

import android.content.Context
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import kotlin.math.roundToInt

class QuickActionsWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_quick_actions)
        val locale = WidgetDataStore.getLocale(context)
        val isDe = WidgetDataStore.isGerman(locale)
        val nf = NumberFormat.getIntegerInstance(locale)
        val snap = WidgetDataStore.load(context)

        val today = LocalDate.now()
        val sameMonth = snap.calYear == today.year && snap.calMonth == today.monthValue
        val workoutCount = if (sameMonth) snap.calWorkoutCount else 0

        val streakLabel = if (isDe) {
            "$workoutCount Workouts · ${snap.streakDays}d Serie"
        } else {
            "$workoutCount workout${if (workoutCount == 1) "" else "s"} · ${snap.streakDays}d streak"
        }
        views.setTextViewText(R.id.quick_streak_text, streakLabel)

        val sameDay = snap.nutDate == today.toString()
        val cal = if (sameDay) snap.nutCalories else 0.0
        val calTgt = if (snap.nutCaloriesTarget > 0) snap.nutCaloriesTarget else 2000.0
        val remaining = (calTgt - cal).roundToInt()
        val calSub = if (remaining >= 0) {
            if (isDe) "${nf.format(remaining)} kcal übrig" else "${nf.format(remaining)} kcal remaining"
        } else {
            if (isDe) "+${nf.format(-remaining)} kcal drüber" else "+${nf.format(-remaining)} kcal over"
        }
        views.setTextViewText(R.id.quick_cal_text, calSub)

        views.setTextViewText(R.id.quick_btn_workout, "+ Workout")
        views.setTextViewText(R.id.quick_btn_meal, if (isDe) "+ Mahlzeit" else "+ Meal")

        views.setOnClickPendingIntent(
            R.id.widget_quick_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_WORKOUT, 3001)
        )
        views.setOnClickPendingIntent(
            R.id.quick_btn_workout,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_START_WORKOUT, 3002)
        )
        views.setOnClickPendingIntent(
            R.id.quick_btn_meal,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_QUICK_FOOD, 3003)
        )

        return views
    }
}
