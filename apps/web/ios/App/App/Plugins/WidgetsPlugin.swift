import Capacitor
import WidgetKit

@objc(WidgetsPlugin)
class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WidgetsPlugin"
    let jsName = "AnvilWidgets"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "syncWidgetData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearWidgetData", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPendingWidgetAction", returnType: CAPPluginReturnPromise),
    ]

    @objc func syncWidgetData(_ call: CAPPluginCall) {
        do {
            var next = try JSONDecoder().decode(Snapshot.self, from: Data((call.getString("json") ?? "").utf8))
            let old = AnvilStore.load()
            // What could not be loaded this time stays, unless someone else signed in
            if old.authToken == next.authToken {
                next.nutrition = next.nutrition ?? old.nutrition
                next.calendar = next.calendar ?? old.calendar
                next.week = next.week ?? old.week
                next.plan = next.plan ?? old.plan
            }
            AnvilStore.save(next)
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve(["ok": true])
        } catch {
            call.reject("Failed to sync widget data: \(error.localizedDescription)")
        }
    }

    @objc func clearWidgetData(_ call: CAPPluginCall) {
        AnvilStore.clear()
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["ok": true])
    }

    @objc func getPendingWidgetAction(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["action": AppLinks.takeAction() ?? NSNull()]) }
    }
}
