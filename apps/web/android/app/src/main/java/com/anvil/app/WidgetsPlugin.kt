package com.anvil.app

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

@CapacitorPlugin(name = "AnvilWidgets")
class WidgetsPlugin : Plugin() {

    @PluginMethod
    fun syncWidgetData(call: PluginCall) {
        try {
            val raw = call.getString("json")
            if (!raw.isNullOrBlank()) {
                WidgetDataStore.saveFromJson(context, JSONObject(raw))
            } else if (call.data != null) {
                WidgetDataStore.saveFromJson(context, JSONObject(call.data.toString()))
            }
            WidgetDataStore.updateAllWidgets(context)
            val ret = JSObject()
            ret.put("ok", true)
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject("Failed to sync widget data: ${e.message}")
        }
    }

    @PluginMethod
    fun clearWidgetData(call: PluginCall) {
        try {
            WidgetDataStore.clear(context)
            val ret = JSObject()
            ret.put("ok", true)
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject("Failed to clear widget data: ${e.message}")
        }
    }

    @PluginMethod
    fun getWidgetStatus(call: PluginCall) {
        val mgr = AppWidgetManager.getInstance(context)
        val snap = WidgetDataStore.load(context)

        val ret = JSObject()
        ret.put("pinSupported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr.isRequestPinAppWidgetSupported)
        for ((type, key) in COUNT_KEYS) ret.put(key, AnvilWidgetProvider.ALL.getValue(type).placed(context).size)
        ret.put("lastUpdatedMs", snap.lastUpdatedMs)
        call.resolve(ret)
    }

    @PluginMethod
    fun requestPinWidget(call: PluginCall) {
        val type = call.getString("type") ?: "calendar"
        val provider = AnvilWidgetProvider.ALL[type] ?: AnvilWidgetProvider.ALL.getValue("calendar")

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            val ret = JSObject()
            ret.put("supported", false)
            ret.put("requested", false)
            call.resolve(ret)
            return
        }

        val mgr = AppWidgetManager.getInstance(context)
        if (!mgr.isRequestPinAppWidgetSupported) {
            val ret = JSObject()
            ret.put("supported", false)
            ret.put("requested", false)
            call.resolve(ret)
            return
        }

        val requested = mgr.requestPinAppWidget(ComponentName(context, provider.javaClass), null, null)
        val ret = JSObject()
        ret.put("supported", true)
        ret.put("requested", requested)
        call.resolve(ret)
    }

    @PluginMethod
    fun getPendingWidgetAction(call: PluginCall) {
        val action = MainActivity.consumePendingWidgetAction()
        val ret = JSObject()
        ret.put("action", action)
        call.resolve(ret)
    }

    private companion object {
        val COUNT_KEYS = mapOf(
            "calendar" to "calendarCount",
            "nutrition" to "nutritionCount",
            "quick_actions" to "quickActionsCount",
            "next_up" to "nextUpCount",
            "week" to "weekCount",
            "water" to "waterCount"
        )
    }
}
