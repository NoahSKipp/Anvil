package com.anvil.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

/** Voice input with the phone's own dialog. It records by itself, so Anvil needs no microphone permission. */
@CapacitorPlugin(name = "Dictation")
class DictationPlugin : Plugin() {

    @PluginMethod
    fun listen(call: PluginCall) {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language") ?: "en-US")
        try {
            startActivityForResult(call, intent, "heard")
        } catch (e: ActivityNotFoundException) {
            call.reject("No voice input on this phone")
        }
    }

    @ActivityCallback
    private fun heard(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val texts = if (result.resultCode == Activity.RESULT_OK) {
            result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
        } else {
            null
        }
        call.resolve(JSObject().put("text", texts?.firstOrNull() ?: ""))
    }
}
