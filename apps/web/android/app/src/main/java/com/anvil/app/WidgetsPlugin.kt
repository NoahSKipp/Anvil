package com.anvil.app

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
    fun getPendingWidgetAction(call: PluginCall) {
        val action = MainActivity.consumePendingWidgetAction()
        val ret = JSObject()
        ret.put("action", action)
        call.resolve(ret)
    }
}
