package com.anvil.app

import android.content.Context
import android.widget.RemoteViews
import java.time.LocalDate
import kotlin.math.roundToInt

/** Water today. The button opens the app and adds a glass there, so it also works offline. */
class WaterWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_water)
        val locale = WidgetDataStore.getLocale(context)
        val isDe = WidgetDataStore.isGerman(locale)
        val snap = WidgetDataStore.load(context)
        val water = if (snap.nutDate == LocalDate.now().toString()) snap.nutWaterMl else 0.0
        val target = if (snap.nutWaterTargetMl > 0) snap.nutWaterTargetMl else 2500.0
        val goal = WidgetDataStore.formatWaterAmount(target, snap.waterUnit, locale)

        views.setTextViewText(R.id.water_title, if (isDe) "Wasser" else "Water")
        views.setTextViewText(R.id.water_now, WidgetDataStore.formatWaterAmount(water, snap.waterUnit, locale))
        views.setTextViewText(R.id.water_target, if (isDe) "von $goal" else "of $goal")
        views.setProgressBar(R.id.water_bar, 100, (water / target * 100).roundToInt().coerceIn(0, 100), false)
        views.setTextViewText(R.id.water_add, if (snap.waterUnit == "oz") "+ 8 oz" else "+ 250 ml")

        views.setOnClickPendingIntent(
            R.id.widget_water_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_NUTRITION, 6001)
        )
        views.setOnClickPendingIntent(
            R.id.water_add,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_ADD_WATER, 6002)
        )
        return views
    }
}
