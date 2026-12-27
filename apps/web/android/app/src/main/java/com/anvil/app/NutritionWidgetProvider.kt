package com.anvil.app

import android.content.Context
import android.graphics.Color
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.roundToInt

class NutritionWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_nutrition)
        val locale = WidgetDataStore.getLocale(context)
        val isDe = WidgetDataStore.isGerman(locale)
        val nf = NumberFormat.getIntegerInstance(locale)
        val snap = WidgetDataStore.load(context)

        val todayStr = LocalDate.now().toString()
        val sameDay = snap.nutDate == todayStr
        val cal = if (sameDay) snap.nutCalories else 0.0
        val calTgt = if (snap.nutCaloriesTarget > 0) snap.nutCaloriesTarget else 2000.0
        val pro = if (sameDay) snap.nutProtein else 0.0
        val proTgt = if (snap.nutProteinTarget > 0) snap.nutProteinTarget else 150.0
        val carb = if (sameDay) snap.nutCarbs else 0.0
        val carbTgt = if (snap.nutCarbsTarget > 0) snap.nutCarbsTarget else 200.0
        val fat = if (sameDay) snap.nutFat else 0.0
        val fatTgt = if (snap.nutFatTarget > 0) snap.nutFatTarget else 70.0
        val water = if (sameDay) snap.nutWaterMl else 0.0
        val waterTgt = if (snap.nutWaterTargetMl > 0) snap.nutWaterTargetMl else 2500.0

        views.setTextViewText(R.id.nut_title, if (isDe) "Ernährung" else "Nutrition")
        views.setTextViewText(R.id.nut_carbs_name, if (isDe) "Kohlenh." else "Carbs")
        views.setTextViewText(R.id.nut_fat_name, if (isDe) "Fett" else "Fat")
        views.setTextViewText(R.id.nut_quick_add, if (isDe) "+ Essen" else "+ Meal")

        val remaining = calTgt.roundToInt() - cal.roundToInt()
        val over = remaining < 0
        views.setTextViewText(R.id.nut_cal_main, nf.format(abs(remaining)))
        views.setTextColor(R.id.nut_cal_main, Color.parseColor(if (over) "#FF8A8A" else "#EDEFEA"))
        views.setTextViewText(
            R.id.nut_cal_label,
            if (over) (if (isDe) "kcal drüber" else "kcal over") else (if (isDe) "kcal übrig" else "kcal left")
        )
        views.setTextViewText(R.id.nut_cal_target, "${nf.format(cal.roundToInt())} / ${nf.format(calTgt.roundToInt())}")

        views.setProgressBar(R.id.nut_cal_bar, 100, clampPct(cal, calTgt), false)
        views.setTextViewText(R.id.nut_protein_val, "${pro.roundToInt()} / ${proTgt.roundToInt()}g")
        views.setProgressBar(R.id.nut_protein_bar, 100, clampPct(pro, proTgt), false)

        views.setTextViewText(R.id.nut_carbs_val, "${carb.roundToInt()} / ${carbTgt.roundToInt()}g")
        views.setProgressBar(R.id.nut_carbs_bar, 100, clampPct(carb, carbTgt), false)

        views.setTextViewText(R.id.nut_fat_val, "${fat.roundToInt()} / ${fatTgt.roundToInt()}g")
        views.setProgressBar(R.id.nut_fat_bar, 100, clampPct(fat, fatTgt), false)

        views.setTextViewText(
            R.id.nut_water_val,
            WidgetDataStore.formatWaterLocalized(water, waterTgt, snap.waterUnit, locale)
        )

        views.setOnClickPendingIntent(
            R.id.widget_nutrition_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_NUTRITION, 2001)
        )
        views.setOnClickPendingIntent(
            R.id.nut_quick_add,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_QUICK_FOOD, 2002)
        )

        return views
    }

    private companion object {
        private fun clampPct(value: Double, target: Double): Int {
            if (target <= 0.0) return 0
            return ((value / target) * 100.0).roundToInt().coerceIn(0, 100)
        }
    }
}
