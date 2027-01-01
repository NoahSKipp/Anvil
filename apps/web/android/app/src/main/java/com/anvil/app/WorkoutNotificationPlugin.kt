package com.anvil.app

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.media.RingtoneManager
import android.net.Uri
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "WorkoutNotification",
    permissions = [Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")]
)
class WorkoutNotificationPlugin : Plugin() {
    companion object {
        @Volatile
        var activePlugin: WorkoutNotificationPlugin? = null
        private const val MAX_SOUND_BYTES = 10 * 1024 * 1024
    }

    override fun load() {
        super.load()
        activePlugin = this
    }

    override fun handleOnResume() {
        super.handleOnResume()
        WorkoutNotifier.appVisible = true
    }

    override fun handleOnPause() {
        WorkoutNotifier.appVisible = false
        super.handleOnPause()
    }

    override fun handleOnDestroy() {
        WorkoutNotifier.appVisible = false
        if (activePlugin === this) activePlugin = null
        super.handleOnDestroy()
    }

    fun emitPending() {
        notifyListeners("restActionPending", JSObject())
    }

    @PluginMethod
    fun show(call: PluginCall) {
        val state = WorkoutNotifier.State(
            workoutTitle = call.getString("workoutTitle") ?: "",
            exercise = call.getString("exercise") ?: "Workout",
            detail = call.getString("detail") ?: "",
            restEndsAt = (call.getDouble("restEndsAt") ?: 0.0).toLong(),
            restTotalSeconds = call.getInt("restTotalSeconds") ?: 0,
            imageUrl = call.getString("imageUrl") ?: "",
            workoutStartedAt = (call.getDouble("workoutStartedAt") ?: 0.0).toLong(),
        )
        WorkoutNotifier.show(context, state)
        call.resolve(JSObject().put("alerts", NotificationManagerCompat.from(context).areNotificationsEnabled()))
    }

    @PluginMethod
    fun setRestSound(call: PluginCall) {
        try {
            val wav = Base64.decode(call.getString("data") ?: "", Base64.DEFAULT)
            WorkoutNotifier.setRestSound(context, call.getString("id") ?: "", wav)
            call.resolve()
        } catch (e: Exception) {
            call.reject("Could not keep the sound", e)
        }
    }

    /** The phone's own list of notification sounds, alarms and ringtones. */
    @PluginMethod
    fun pickPhoneSound(call: PluginCall) {
        val picker = Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALL)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "Rest timer sound")
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false)
        try {
            startActivityForResult(call, picker, "phoneSoundPicked")
        } catch (e: Exception) {
            call.reject("Your phone has no list of sounds. Choose an audio file instead.", e)
        }
    }

    @ActivityCallback
    private fun phoneSoundPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        @Suppress("DEPRECATION")
        val uri = result.data?.getParcelableExtra<Uri>(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject())
            return
        }
        Thread {
            try {
                val bytes = context.contentResolver.openInputStream(uri)!!.use { input ->
                    val out = java.io.ByteArrayOutputStream()
                    val part = ByteArray(64 * 1024)
                    while (out.size() <= MAX_SOUND_BYTES) {
                        val n = input.read(part)
                        if (n < 0) break
                        out.write(part, 0, n)
                    }
                    out.toByteArray()
                }
                if (bytes.size > MAX_SOUND_BYTES) {
                    call.reject("This sound is too large. Choose another one.")
                } else {
                    val name = RingtoneManager.getRingtone(context, uri)?.getTitle(context) ?: ""
                    call.resolve(JSObject().put("name", name).put("data", Base64.encodeToString(bytes, Base64.NO_WRAP)))
                }
            } catch (e: Exception) {
                call.reject("Your phone does not share this sound. Choose another one or an audio file.", e)
            }
        }.start()
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        WorkoutNotifier.cancel(context)
        call.resolve()
    }

    @PluginMethod
    fun drain(call: PluginCall) {
        val arr = JSArray()
        WorkoutNotifier.drainActions(context).forEach { arr.put(it) }
        call.resolve(JSObject().put("actions", arr))
    }

    @PluginMethod
    fun ensurePermission(call: PluginCall) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
        } else {
            requestPermissionForAlias("notifications", call, "permissionResult")
        }
    }

    @PermissionCallback
    private fun permissionResult(call: PluginCall) {
        call.resolve(JSObject().put("granted", getPermissionState("notifications") == PermissionState.GRANTED))
    }
}
