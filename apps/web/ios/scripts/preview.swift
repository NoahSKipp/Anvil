import SwiftUI
import UIKit
import WidgetKit

/// Draws the widgets and the lock screen workout into pictures, see smoke.sh.
@main
struct Preview {
    @MainActor static func main() {
        let out = CommandLine.arguments[1]
        let entry = AnvilEntry.sample
        let small = CGSize(width: 170, height: 170), medium = CGSize(width: 364, height: 170), large = CGSize(width: 364, height: 382)
        draw(CalendarView(drawnFamily: .systemMedium, entry: entry), medium, "\(out)/widget-calendar.png")
        draw(CalendarView(drawnFamily: .systemLarge, entry: entry), large, "\(out)/widget-calendar-large.png")
        draw(NutritionView(drawnFamily: .systemMedium, entry: entry), medium, "\(out)/widget-nutrition.png")
        draw(NutritionView(drawnFamily: .systemSmall, entry: entry), small, "\(out)/widget-nutrition-small.png")
        draw(NextUpView(drawnFamily: .systemMedium, entry: entry), medium, "\(out)/widget-next.png")
        draw(NextUpView(drawnFamily: .systemSmall, entry: entry), small, "\(out)/widget-next-small.png")
        draw(WeekView(entry: entry), medium, "\(out)/widget-week.png")
        draw(WaterView(entry: entry), small, "\(out)/widget-water.png")
        draw(QuickActionsView(entry: entry), medium, "\(out)/widget-quick.png")
        // The smallest iPhone, where text is cut first
        let se = CGSize(width: 321, height: 148), seSmall = CGSize(width: 148, height: 148)
        draw(CalendarView(drawnFamily: .systemMedium, entry: entry), se, "\(out)/widget-se-calendar.png")
        draw(WeekView(entry: entry), se, "\(out)/widget-se-week.png")
        draw(NutritionView(drawnFamily: .systemMedium, entry: entry), se, "\(out)/widget-se-nutrition.png")
        draw(NextUpView(drawnFamily: .systemMedium, entry: entry), se, "\(out)/widget-se-next.png")
        draw(QuickActionsView(entry: entry), se, "\(out)/widget-se-quick.png")
        draw(NutritionView(drawnFamily: .systemSmall, entry: entry), seSmall, "\(out)/widget-se-nutrition-small.png")
        draw(NextUpView(drawnFamily: .systemSmall, entry: entry), seSmall, "\(out)/widget-se-next-small.png")
        draw(WaterView(entry: entry), seSmall, "\(out)/widget-se-water.png")
        let workout = WorkoutAttributes(title: "Push day", startedAt: Date(timeIntervalSinceNow: -1500))
        let rest = WorkoutAttributes.ContentState(exercise: "Bench Press (Barbell)", detail: "Set 3 of 4 · 80 kg × 8", restEndsAt: Date(timeIntervalSinceNow: 75), restTotalSeconds: 120)
        draw(LockScreenView(workout: workout, state: rest, resting: true).padding(-16), CGSize(width: 364, height: 160), "\(out)/lock-rest.png")
        draw(LockScreenView(workout: workout, state: rest, resting: false).padding(-16), CGSize(width: 364, height: 90), "\(out)/lock-set.png")
    }

    @MainActor static func draw(_ view: some View, _ size: CGSize, _ path: String) {
        let renderer = ImageRenderer(content: view.padding(16).frame(width: size.width, height: size.height).background(Color.slate))
        renderer.scale = 2
        guard let png = renderer.uiImage?.pngData() else { return print("no picture for \(path)") }
        try? png.write(to: URL(fileURLWithPath: path))
    }
}
