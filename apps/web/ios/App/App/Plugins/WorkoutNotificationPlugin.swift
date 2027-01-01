import Capacitor
import UserNotifications

/// The running workout outside the app: a Live Activity, and an alert once the rest is over.
@objc(WorkoutNotificationPlugin)
class WorkoutNotificationPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WorkoutNotificationPlugin"
    let jsName = "WorkoutNotification"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ensurePermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRestSound", returnType: CAPPluginReturnPromise),
    ]

    override func load() {
        NotificationCenter.default.addObserver(forName: RestActions.pending, object: nil, queue: .main) { [weak self] _ in
            self?.notifyListeners("restActionPending", data: [:])
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        let title = call.getString("workoutTitle") ?? "Workout"
        let started = call.getDouble("workoutStartedAt") ?? 0
        let ends = call.getDouble("restEndsAt") ?? 0
        let state = WorkoutAttributes.ContentState(
            exercise: call.getString("exercise") ?? "",
            detail: call.getString("detail") ?? "",
            restEndsAt: ends > 0 ? Date(timeIntervalSince1970: ends / 1000) : nil,
            restTotalSeconds: call.getInt("restTotalSeconds") ?? 0
        )
        Task { @MainActor in
            await WorkoutActivity.show(title: title, startedAt: started > 0 ? Date(timeIntervalSince1970: started / 1000) : Date(), state: state)
            call.resolve()
        }
    }

    /// iPhone plays sounds for notifications from this folder of the app.
    @objc func setRestSound(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        guard !id.isEmpty, id.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }) else {
            return call.reject("Unknown sound")
        }
        if id == "silent" {
            AnvilStore.defaults.set("", forKey: RestSound.key)
            return call.resolve()
        }
        let files = FileManager.default
        guard let wav = Data(base64Encoded: call.getString("data") ?? ""), !wav.isEmpty,
              let library = files.urls(for: .libraryDirectory, in: .userDomainMask).first else {
            return call.reject("Could not keep the sound")
        }
        let folder = library.appendingPathComponent("Sounds", isDirectory: true)
        let name = "rest-\(id).wav"
        do {
            try files.createDirectory(at: folder, withIntermediateDirectories: true)
            try wav.write(to: folder.appendingPathComponent(name), options: [.atomic, .noFileProtection])
            AnvilStore.defaults.set(name, forKey: RestSound.key)
            for old in try files.contentsOfDirectory(atPath: folder.path) where old.hasPrefix("rest-") && old != name {
                try? files.removeItem(at: folder.appendingPathComponent(old))
            }
            call.resolve()
        } catch {
            call.reject("Could not keep the sound", nil, error)
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        Task { @MainActor in
            await WorkoutActivity.end()
            _ = RestActions.drain()
            call.resolve()
        }
    }

    @objc func drain(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["actions": RestActions.drain()]) }
    }

    @objc func ensurePermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
            call.resolve(["granted": granted])
        }
    }
}
