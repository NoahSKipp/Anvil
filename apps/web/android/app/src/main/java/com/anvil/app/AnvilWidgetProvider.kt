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

    fun placed(context: Context): IntArray =
        AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, javaClass))

    fun updateAll(context: Context) {
        val ids = placed(context)
        if (ids.isNotEmpty()) {
            AppWidgetManager.getInstance(context).updateAppWidget(ids, buildRemoteViews(context))
        }
    }

    companion object {
        /** By the names src/lib/widgets.ts uses. */
        val ALL: Map<String, AnvilWidgetProvider> by lazy {
            mapOf(
                "calendar" to WorkoutCalendarWidgetProvider(),
                "nutrition" to NutritionWidgetProvider(),
                "quick_actions" to QuickActionsWidgetProvider(),
                "next_up" to NextUpWidgetProvider(),
                "week" to WeekWidgetProvider(),
                "water" to WaterWidgetProvider()
            )
        }
    }
}
