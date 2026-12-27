package com.anvil.app

import android.content.Context
import android.view.View
import android.widget.RemoteViews
import java.time.LocalDate

/** The next routine of the rotation, with a button that starts it. */
class NextUpWidgetProvider : AnvilWidgetProvider() {

    override fun buildRemoteViews(context: Context): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_next_up)
        val isDe = WidgetDataStore.isGerman(WidgetDataStore.getLocale(context))
        fun pick(en: String, de: String) = if (isDe) de else en
        val snap = WidgetDataStore.load(context)
        val today = LocalDate.now()
        // The app plans a week ahead; after that the last day stays
        val day = snap.plan.lastOrNull { it.date <= today.toString() } ?: snap.plan.firstOrNull()

        var eyebrow = pick("Next up", "Als Nächstes")
        val title: String
        var preview = ""
        var detail = ""
        var button = pick("Open", "Öffnen")
        var action = WidgetDataStore.ACTION_OPEN_WORKOUT
        val rest = pick("Rest day", "Ruhetag")

        if (day == null) {
            title = pick("Plan your week", "Plane deine Woche")
            preview = pick("Put your routines in an order", "Bring deine Routinen in eine Reihenfolge")
        } else if (day.kind == "done" || (day.kind == "train" && snap.trainedOn(today))) {
            eyebrow = pick("Done for today", "Für heute geschafft")
            title = day.nextName.ifBlank { rest }
            preview = pick("Up next", "Danach dran")
        } else if (day.kind == "rest") {
            eyebrow = pick("Today", "Heute")
            title = rest
            if (day.nextName.isNotBlank()) preview = pick("Then ${day.nextName}", "Danach ${day.nextName}")
        } else if (day.kind == "train") {
            title = day.name
            preview = day.preview
            detail = pick(
                "${day.exercises} exercise${if (day.exercises == 1) "" else "s"} · ${day.sets} set${if (day.sets == 1) "" else "s"}",
                "${day.exercises} Übung${if (day.exercises == 1) "" else "en"} · ${day.sets} ${if (day.sets == 1) "Satz" else "Sätze"}"
            )
            button = "Start"
            action = WidgetDataStore.ACTION_START_ROUTINE + day.routineId
        } else {
            title = pick("Deleted routine", "Gelöschte Routine")
            preview = pick("Edit your rotation in the app", "Passe deinen Plan in der App an")
        }

        views.setTextViewText(R.id.next_eyebrow, eyebrow)
        views.setTextViewText(R.id.next_title, title)
        views.setTextViewText(R.id.next_preview, preview)
        views.setTextViewText(R.id.next_detail, detail)
        views.setTextViewText(R.id.next_start, button)
        views.setTextViewText(
            R.id.next_position,
            if (day != null && day.total > 1) pick("Day ${day.position} of ${day.total}", "Tag ${day.position} von ${day.total}") else ""
        )
        // Nothing to start on a rest day: a tap anywhere opens the app
        val idle = day != null && action == WidgetDataStore.ACTION_OPEN_WORKOUT && day.kind != "unknown"
        views.setViewVisibility(R.id.next_start, if (idle) View.INVISIBLE else View.VISIBLE)

        views.setOnClickPendingIntent(
            R.id.widget_next_root,
            WidgetDataStore.buildActionPendingIntent(context, WidgetDataStore.ACTION_OPEN_WORKOUT, 4001)
        )
        views.setOnClickPendingIntent(
            R.id.next_start,
            WidgetDataStore.buildActionPendingIntent(context, action, 4002)
        )
        return views
    }
}
