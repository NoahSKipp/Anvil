package com.anvil.app

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews

/** What all home screen widgets share: draw what is stored, then ask the server if that is old. */
abstract class AnvilWidgetProvider : AppWidgetProvider() {

    protected abstract fun buildRemoteViews(context: Context): RemoteViews

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetManager.updateAppWidget(appWidgetIds, buildRemoteViews(context))

        val snap = WidgetDataStore.load(context)
        if (snap.hasCredentials && WidgetDataStore.isStale(context)) {
            val pendingResult = goAsync()
            val appCtx = context.applicationContext
            Thread {
                try {
                    WidgetDataStore.refreshFromServerBlocking(appCtx)
                } finally {
                    pendingResult.finish()
                }
            }.start()
        }
    }

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, javaClass))
        if (ids.isNotEmpty()) manager.updateAppWidget(ids, buildRemoteViews(context))
    }

    companion object {
        val ALL: List<AnvilWidgetProvider> by lazy {
            listOf(
                WorkoutCalendarWidgetProvider(),
                NutritionWidgetProvider(),
                QuickActionsWidgetProvider(),
                NextUpWidgetProvider(),
                WeekWidgetProvider(),
                WaterWidgetProvider()
            )
        }
    }
}
