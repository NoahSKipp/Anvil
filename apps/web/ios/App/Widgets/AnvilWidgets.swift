import SwiftUI
import WidgetKit

#if !WIDGET_PREVIEW
@main
struct AnvilWidgetBundle: WidgetBundle {
    var body: some Widget {
        NextUpWidget()
        WeekWidget()
        CalendarWidget()
        NutritionWidget()
        WaterWidget()
        QuickActionsWidget()
        WorkoutLiveActivity()
    }
}
#endif

// MARK: Look

extension Color {
    static let slate = Color(red: 0x1B / 255, green: 0x20 / 255, blue: 0x23 / 255)
    static let raised = Color(red: 0x2B / 255, green: 0x32 / 255, blue: 0x36 / 255)
    static let chalk = Color(red: 0xED / 255, green: 0xEF / 255, blue: 0xEA / 255)
    static let chalkMuted = Color(red: 0xA3 / 255, green: 0xAB / 255, blue: 0xA9 / 255)
    static let ember = Color(red: 0xFF / 255, green: 0x6A / 255, blue: 0x3D / 255)
    static let over = Color(red: 0xFF / 255, green: 0x8A / 255, blue: 0x8A / 255)
    static let protein = Color(red: 0xF2 / 255, green: 0x8B / 255, blue: 0x6B / 255)
    static let carbs = Color(red: 0xE5 / 255, green: 0xC1 / 255, blue: 0x5C / 255)
    static let fat = Color(red: 0x9F / 255, green: 0xB8 / 255, blue: 0x8A / 255)
    static let water = Color(red: 0x7C / 255, green: 0xB3 / 255, blue: 0xD6 / 255)
}

extension Font {
    /// Close to the narrow letters in the app
    static func number(_ size: CGFloat) -> Font { .system(size: size, weight: .bold).width(.condensed) }
}

extension View {
    @ViewBuilder func anvilBackground() -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(Color.slate, for: .widget)
        } else {
            padding().frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.slate)
        }
    }
}

enum DeepLink {
    static func url(_ action: String) -> URL { URL(string: "anvil://widget/\(action)")! }
}

enum Copy {
    static let german = Locale.current.language.languageCode?.identifier == "de"
    static func pick(_ en: String, _ de: String) -> String { german ? de : en }
    static func whole(_ value: Double) -> String { Int(value.rounded()).formatted() }

    /// Short in every language, so it fits next to the other large figures
    static func duration(_ seconds: Double) -> String {
        let minutes = Int(seconds) / 60
        return minutes >= 60 ? "\(minutes / 60)h \(minutes % 60)m" : "\(minutes)m"
    }

    static func streak(_ month: Snapshot.Month) -> String {
        let one = month.streak == 1
        if month.streakWeeks == nil { return pick("day streak", one ? "Tag Serie" : "Tage Serie") }
        if month.streakFrozen == true { return pick(one ? "week, frozen" : "weeks, frozen", one ? "Woche, Pause" : "Wochen, Pause") }
        return pick("week streak", one ? "Woche Serie" : "Wochen Serie")
    }

    static func volume(_ kg: Double, _ unit: String) -> String {
        let value = unit == "lb" ? kg * 2.20462262 : kg
        return value >= 1000 ? "\((value / 1000).formatted(.number.precision(.fractionLength(1))))k \(unit)" : "\(whole(value)) \(unit)"
    }

    static func water(_ day: Snapshot.Day, _ unit: String) -> String {
        if unit == "oz" { return "\(whole(day.waterMl / 29.5735)) / \(whole(day.waterTargetMl / 29.5735)) oz" }
        let litres = { (ml: Double) in (ml / 1000).formatted(.number.precision(.fractionLength(1))) }
        return "\(litres(day.waterMl)) / \(litres(day.waterTargetMl)) L"
    }

    static func waterAmount(_ ml: Double, _ unit: String) -> String {
        // Two places, so a glass of 250 ml always shows
        unit == "oz" ? "\(whole(ml / 29.5735)) oz" : "\((ml / 1000).formatted(.number.precision(.fractionLength(1...2)))) L"
    }

    static func workouts(_ count: Int) -> String {
        german ? (count == 1 ? "Workout" : "Workouts") : (count == 1 ? "workout" : "workouts")
    }
}

// MARK: Data

struct AnvilEntry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot

    /// Yesterday's meals and last month's workouts don't count any more.
    var day: Snapshot.Day {
        var day = snapshot.nutrition ?? .init()
        if day.date != AnvilStore.isoDay.string(from: date) {
            day.calories = 0; day.protein = 0; day.carbs = 0; day.fat = 0; day.waterMl = 0
        }
        return day
    }

    var month: Snapshot.Month {
        let now = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: date)
        guard let month = snapshot.calendar, month.year == now.year, month.month == now.month else {
            var empty = Snapshot.Month()
            empty.streakDays = snapshot.calendar?.streakDays ?? 0
            empty.streakWeeks = snapshot.calendar?.streakWeeks
            empty.streakFrozen = snapshot.calendar?.streakFrozen
            return empty
        }
        return month
    }

    var week: Snapshot.Week {
        guard let week = snapshot.week, week.start == AnvilStore.isoDay.string(from: AnvilStore.monday(of: date)), week.seconds.count == 7 else { return .init() }
        return week
    }

    /// The app plans a week ahead; after that the last day stays.
    var plan: Snapshot.PlanDay? {
        let today = AnvilStore.isoDay.string(from: date)
        return snapshot.plan?.last { $0.date <= today } ?? snapshot.plan?.first
    }

    var trainedToday: Bool { month.workoutDays.contains(Calendar(identifier: .gregorian).component(.day, from: date)) }

    static var sample: AnvilEntry {
        var s = Snapshot(apiBaseUrl: "sample", authToken: "sample")
        let now = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: Date())
        s.calendar = .init(year: now.year ?? 0, month: now.month ?? 0, workoutDays: [2, 4, 7, 9, 12, 14, 17], workoutCount: 7,
                           totalDurationSeconds: 25_200, totalVolumeKg: 48_300, streakDays: 3, streakWeeks: 3)
        s.nutrition = .init(date: AnvilStore.isoDay.string(from: Date()), dayType: "training", calories: 1640, caloriesTarget: 2600,
                            protein: 118, proteinTarget: 170, carbs: 172, carbsTarget: 280, fat: 48, fatTarget: 80, waterMl: 1500, waterTargetMl: 3000)
        s.week = .init(start: AnvilStore.isoDay.string(from: AnvilStore.monday(of: Date())), seconds: [3300, 0, 2700, 0, 4200, 0, 0], workouts: 3)
        s.plan = [.init(date: AnvilStore.isoDay.string(from: Date()), kind: "train", routineId: "sample", name: Copy.pick("Push day", "Push-Tag"), exercises: 5, sets: 18,
                        preview: "Bench Press · Overhead Press · Dips", position: 2, total: 4, nextName: "Pull day")]
        return AnvilEntry(date: Date(), snapshot: s)
    }
}

struct AnvilProvider: TimelineProvider {
    func placeholder(in context: Context) -> AnvilEntry { .sample }

    func getSnapshot(in context: Context, completion: @escaping (AnvilEntry) -> Void) {
        let stored = AnvilStore.load()
        completion(context.isPreview && !stored.signedIn ? .sample : AnvilEntry(date: Date(), snapshot: stored))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AnvilEntry>) -> Void) {
        Task {
            let stored = AnvilStore.load()
            // The app has just sent fresh numbers itself when it asked for this
            let fresh = Date().timeIntervalSince1970 * 1000 - (stored.lastUpdatedMs ?? 0) < 60_000
            let snapshot = fresh ? stored : await AnvilStore.refresh()
            let now = Date()
            let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
            completion(Timeline(
                entries: [AnvilEntry(date: now, snapshot: snapshot), AnvilEntry(date: midnight, snapshot: snapshot)],
                policy: .after(now.addingTimeInterval(30 * 60))
            ))
        }
    }
}

struct SignedIn<Content: View>: View {
    let entry: AnvilEntry
    @ViewBuilder let content: Content

    var body: some View {
        if entry.snapshot.signedIn {
            content
        } else {
            VStack(spacing: 4) {
                Text("Anvil").font(.headline).foregroundStyle(Color.chalk)
                Text(Copy.pick("Open the app and sign in", "App öffnen und anmelden"))
                    .font(.caption).foregroundStyle(Color.chalkMuted).multilineTextAlignment(.center)
            }
        }
    }
}

struct Pill: View {
    let text: String
    /// Color of the button; without one it stays in the background
    var fill: Color?

    var body: some View {
        Text(text)
            .font(.footnote.weight(.semibold))
            .lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 13).padding(.vertical, 8)
            .frame(maxWidth: .infinity)
            .background(fill ?? Color.raised, in: RoundedRectangle(cornerRadius: 12))
            .foregroundStyle(fill == nil ? Color.chalk : Color.slate)
    }
}

struct Bar: View {
    let value: Double
    let target: Double
    let color: Color
    var height: CGFloat = 5

    var body: some View {
        GeometryReader { box in
            Capsule().fill(Color.raised)
                .overlay(alignment: .leading) {
                    Capsule().fill(color).frame(width: box.size.width * (target > 0 ? min(max(value / target, 0), 1) : 0))
                }
        }
        .frame(height: height)
    }
}

// MARK: Workout calendar

struct CalendarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "calendar", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { CalendarView(entry: entry) }
                .anvilBackground()
                .widgetURL(DeepLink.url("open_workout"))
        }
        .configurationDisplayName(Copy.pick("Workout Calendar", "Trainingskalender"))
        .description(Copy.pick("Your training days this month.", "Deine Trainingstage in diesem Monat."))
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

struct CalendarView: View {
    @Environment(\.widgetFamily) private var placedFamily
    /// Set when the view is drawn outside a widget
    var drawnFamily: WidgetFamily?
    private var family: WidgetFamily { drawnFamily ?? placedFamily }
    let entry: AnvilEntry

    var body: some View {
        let title = entry.date.formatted(.dateTime.month(.wide)).capitalized
        let month = entry.month
        let figures = [
            Figure(value: "\(month.workoutCount)", label: Copy.workouts(month.workoutCount)),
            Figure(value: Copy.duration(month.totalDurationSeconds), label: Copy.pick("duration", "Dauer")),
            Figure(value: Copy.volume(month.totalVolumeKg, entry.snapshot.weightUnit), label: Copy.pick("volume", "Volumen")),
        ]
        if family == .systemLarge {
            VStack(alignment: .leading, spacing: 14) {
                Heading(text: title)
                HStack {
                    ForEach(figures.indices, id: \.self) { i in figures[i].frame(maxWidth: .infinity, alignment: .leading) }
                }
                MonthGrid(entry: entry, size: 14)
            }
        } else {
            HStack(spacing: 14) {
                Figures(title: title, figures: figures)
                MonthGrid(entry: entry, size: 10)
            }
        }
    }
}

/// The logo, from the same drawing as on Android
struct AnvilMark: Shape {
    func path(in rect: CGRect) -> Path {
        // Drawn on a 320 square; the anvil itself is 280.5 by 170, starting at (19.5, 75)
        let scale = min(rect.width / 280.5, rect.height / 170)
        func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + (x - 19.5) * scale, y: rect.minY + (y - 75) * scale) }
        var path = Path()
        path.move(to: at(102, 75))
        path.addLine(to: at(292, 75))
        path.addCurve(to: at(300, 83), control1: at(297, 75), control2: at(300, 78))
        path.addLine(to: at(300, 99))
        path.addLine(to: at(88, 99))
        path.addLine(to: at(97, 80))
        path.addCurve(to: at(102, 75), control1: at(98, 77), control2: at(99.5, 75))
        path.closeSubpath()
        path.move(to: at(88, 109))
        path.addLine(to: at(300, 109))
        path.addLine(to: at(300, 133))
        path.addCurve(to: at(292, 143), control1: at(300, 138), control2: at(297, 141))
        path.addLine(to: at(256, 151))
        path.addCurve(to: at(242, 171), control1: at(246, 153), control2: at(240, 161))
        path.addCurve(to: at(278, 217), control1: at(245, 189), control2: at(256, 207))
        path.addCurve(to: at(284, 227), control1: at(282, 219), control2: at(284, 223))
        path.addLine(to: at(284, 239))
        path.addCurve(to: at(278, 245), control1: at(284, 242), control2: at(281, 245))
        path.addLine(to: at(216, 245))
        path.addCurve(to: at(210, 240), control1: at(213, 245), control2: at(211, 243))
        path.addCurve(to: at(179, 218), control1: at(206, 227), control2: at(194, 218))
        path.addCurve(to: at(148, 240), control1: at(164, 218), control2: at(152, 227))
        path.addCurve(to: at(142, 245), control1: at(147, 243), control2: at(145, 245))
        path.addLine(to: at(80, 245))
        path.addCurve(to: at(74, 239), control1: at(77, 245), control2: at(74, 242))
        path.addLine(to: at(74, 227))
        path.addCurve(to: at(80, 217), control1: at(74, 223), control2: at(76, 219))
        path.addCurve(to: at(116, 171), control1: at(102, 207), control2: at(113, 189))
        path.addCurve(to: at(99, 150), control1: at(118, 159), control2: at(111, 152))
        path.addCurve(to: at(22, 129), control1: at(68, 146), control2: at(38, 138))
        path.addCurve(to: at(24, 118.5), control1: at(18, 126.5), control2: at(19, 120))
        path.addLine(to: at(88, 109))
        path.closeSubpath()
        return path
    }
}

struct Logo: View {
    var body: some View {
        AnvilMark().fill(Color.ember).frame(width: 21, height: 12.7).accessibilityHidden(true)
    }
}

/// Every widget starts the same: the logo at the top left, then what it is about
struct Heading<Detail: View>: View {
    let text: String
    @ViewBuilder let detail: Detail

    var body: some View {
        HStack(spacing: 7) {
            Logo()
            Text(text).font(.caption.weight(.semibold)).foregroundStyle(Color.chalk).lineLimit(1).minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            detail.font(.caption).foregroundStyle(Color.chalkMuted).lineLimit(1)
        }
    }
}

extension Heading where Detail == EmptyView {
    init(text: String) { self.init(text: text) { EmptyView() } }
}

/// A large number with its unit on the same line
struct Hero: View {
    let value: String
    let label: String
    var color = Color.chalk
    var detail = ""

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(value).font(.number(30)).monospacedDigit().foregroundStyle(color).minimumScaleFactor(0.7)
            Text(label).font(.caption).foregroundStyle(Color.chalkMuted).minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            Text(detail).font(.caption).monospacedDigit().foregroundStyle(Color.chalkMuted)
        }
        .lineLimit(1)
    }
}

struct Figure: View {
    let value: String
    let label: String
    var size: CGFloat = 21

    var body: some View {
        VStack(alignment: .leading, spacing: -2) {
            Text(value).font(.number(size)).foregroundStyle(Color.chalk).lineLimit(1).minimumScaleFactor(0.6)
            Text(label).font(.system(size: 10)).foregroundStyle(Color.chalkMuted).lineLimit(1).minimumScaleFactor(0.7)
        }
    }
}

/// The left side of a wide widget: figures of the same size.
struct Figures: View {
    let title: String
    let figures: [Figure]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Heading(text: title)
            ForEach(figures.indices, id: \.self) { i in
                Spacer(minLength: 0)
                figures[i]
            }
        }
        .frame(width: 104, alignment: .leading)
        .frame(maxHeight: .infinity, alignment: .top)
    }
}

struct MonthGrid: View {
    let entry: AnvilEntry
    let size: CGFloat

    var body: some View {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = .current
        let first = calendar.date(from: calendar.dateComponents([.year, .month], from: entry.date)) ?? entry.date
        let count = calendar.range(of: .day, in: .month, for: first)?.count ?? 30
        let offset = (calendar.component(.weekday, from: first) + 5) % 7 // Monday first
        let today = calendar.component(.day, from: entry.date)
        let trained = Set(entry.month.workoutDays)

        return VStack(spacing: 3) {
            ForEach(0..<((offset + count + 6) / 7), id: \.self) { row in
                HStack(spacing: 3) {
                    ForEach(0..<7, id: \.self) { column in
                        let day = row * 7 + column - offset + 1
                        cell(day >= 1 && day <= count ? day : nil, trained: trained.contains(day), today: day == today, past: day < today)
                    }
                }
                .frame(maxHeight: .infinity)
            }
        }
    }

    /// Blocks instead of a plain calendar: orange for training, dark for days that are over
    private func cell(_ day: Int?, trained: Bool, today: Bool, past: Bool) -> some View {
        let block = RoundedRectangle(cornerRadius: size * 0.45)
        return Text(day.map(String.init) ?? "")
            .font(.system(size: size, weight: trained || today ? .bold : .regular)).monospacedDigit()
            .foregroundStyle(trained ? Color.slate : today ? Color.ember : Color.chalkMuted)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                if day != nil {
                    if trained { block.fill(Color.ember) } else if today || past { block.fill(Color.raised) }
                    if today && !trained { block.strokeBorder(Color.ember, lineWidth: 1.5) }
                }
            }
    }
}

// MARK: Next up

struct NextUpWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "next_up", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { NextUpView(entry: entry) }
                .anvilBackground()
                .widgetURL(DeepLink.url("open_workout"))
        }
        .configurationDisplayName(Copy.pick("Next Up", "Als Nächstes"))
        .description(Copy.pick("The next routine of your rotation.", "Die nächste Routine deines Plans."))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct NextUpView: View {
    @Environment(\.widgetFamily) private var placedFamily
    /// Set when the view is drawn outside a widget
    var drawnFamily: WidgetFamily?
    private var family: WidgetFamily { drawnFamily ?? placedFamily }
    let entry: AnvilEntry

    private struct Shown {
        var eyebrow = Copy.pick("Next up", "Als Nächstes")
        var title: String
        var preview = ""
        var detail = ""
        var routineId: String?
    }

    private var shown: Shown {
        let rest = Copy.pick("Rest day", "Ruhetag")
        guard let day = entry.plan else {
            return Shown(title: Copy.pick("Plan your week", "Plane deine Woche"),
                         preview: Copy.pick("Put your routines in an order", "Bring deine Routinen in eine Reihenfolge"))
        }
        if day.kind == "done" || (day.kind == "train" && entry.trainedToday) {
            return Shown(eyebrow: Copy.pick("Done for today", "Für heute geschafft"), title: day.nextName.isEmpty ? rest : day.nextName,
                         preview: Copy.pick("Up next", "Danach dran"))
        }
        switch day.kind {
        case "train":
            return Shown(
                title: day.name, preview: day.preview,
                detail: Copy.pick(
                    "\(day.exercises) exercise\(day.exercises == 1 ? "" : "s") · \(day.sets) set\(day.sets == 1 ? "" : "s")",
                    "\(day.exercises) Übung\(day.exercises == 1 ? "" : "en") · \(day.sets) \(day.sets == 1 ? "Satz" : "Sätze")"
                ),
                routineId: day.routineId
            )
        case "rest":
            return Shown(eyebrow: Copy.pick("Today", "Heute"), title: rest,
                         preview: day.nextName.isEmpty ? "" : Copy.pick("Then \(day.nextName)", "Danach \(day.nextName)"))
        default:
            return Shown(title: Copy.pick("Deleted routine", "Gelöschte Routine"),
                         preview: Copy.pick("Edit your rotation in the app", "Passe deinen Plan in der App an"))
        }
    }

    var body: some View {
        let now = shown
        VStack(alignment: .leading, spacing: 4) {
            Heading(text: now.eyebrow) {
                if family != .systemSmall, let day = entry.plan, day.total > 1 {
                    Text(Copy.pick("Day \(day.position) of \(day.total)", "Tag \(day.position) von \(day.total)"))
                }
            }
            Spacer(minLength: 0)
            Text(now.title).font(.number(30)).foregroundStyle(Color.chalk).lineLimit(family == .systemSmall ? 2 : 1).minimumScaleFactor(0.6)
            Text(now.preview).font(.caption).foregroundStyle(Color.chalkMuted).lineLimit(family == .systemSmall ? 2 : 1)
            Spacer(minLength: 0)
            HStack {
                Text(now.detail).font(.caption).foregroundStyle(Color.chalkMuted).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 4)
                if family != .systemSmall, let id = now.routineId {
                    Link(destination: DeepLink.url("start_routine:\(id)")) { Pill(text: "Start", fill: .ember).fixedSize() }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: This week

struct WeekWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "week", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { WeekView(entry: entry) }
                .anvilBackground()
                .widgetURL(DeepLink.url("open_workout"))
        }
        .configurationDisplayName(Copy.pick("This Week", "Diese Woche"))
        .description(Copy.pick("A bar for every day you trained.", "Ein Balken für jeden Trainingstag."))
        .supportedFamilies([.systemMedium])
    }
}

struct WeekView: View {
    let entry: AnvilEntry

    var body: some View {
        let week = entry.week
        let longest = max(week.seconds.max() ?? 0, 1)
        let calendar = Calendar(identifier: .gregorian)
        let today = (calendar.component(.weekday, from: entry.date) + 5) % 7
        let names = Calendar.current.veryShortStandaloneWeekdaySymbols
        HStack(spacing: 14) {
            Figures(title: Copy.pick("This week", "Diese Woche"), figures: [
                Figure(value: "\(week.workouts)", label: Copy.workouts(week.workouts)),
                Figure(value: Copy.duration(week.seconds.reduce(0, +)), label: Copy.pick("duration", "Dauer")),
                Figure(value: "\(entry.month.streak)", label: Copy.streak(entry.month)),
            ])
            HStack(spacing: 5) {
                ForEach(0..<7, id: \.self) { i in
                    VStack(spacing: 4) {
                        GeometryReader { box in
                            RoundedRectangle(cornerRadius: 5).fill(Color.raised)
                                .overlay(alignment: .bottom) {
                                    // Short sessions stay visible: a trained day fills at least a quarter
                                    if week.seconds[i] > 0 {
                                        RoundedRectangle(cornerRadius: 5).fill(Color.ember).frame(height: box.size.height * (0.25 + 0.75 * week.seconds[i] / longest))
                                    }
                                }
                        }
                        Text(names[(i + 1) % 7]).font(.system(size: 10, weight: i == today ? .bold : .regular)).foregroundStyle(i == today ? Color.ember : Color.chalkMuted)
                    }
                }
            }
        }
    }
}

// MARK: Water

struct WaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "water", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { WaterView(entry: entry) }
                .anvilBackground()
                // A small widget is one single button
                .widgetURL(DeepLink.url("add_water"))
        }
        .configurationDisplayName(Copy.pick("Water", "Wasser"))
        .description(Copy.pick("Water today. A tap adds a glass.", "Wasser heute. Ein Tippen fügt ein Glas hinzu."))
        .supportedFamilies([.systemSmall])
    }
}

struct WaterView: View {
    let entry: AnvilEntry

    var body: some View {
        let day = entry.day
        let unit = entry.snapshot.waterUnit
        VStack(alignment: .leading, spacing: 7) {
            Heading(text: Copy.pick("Water", "Wasser"))
            Spacer(minLength: 0)
            Hero(value: Copy.waterAmount(day.waterMl, unit), label: Copy.pick("of ", "von ") + Copy.waterAmount(day.waterTargetMl, unit))
            Bar(value: day.waterMl, target: day.waterTargetMl, color: .water, height: 6)
            Spacer(minLength: 0)
            Pill(text: unit == "oz" ? "+ 8 oz" : "+ 250 ml", fill: .water)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Nutrition

struct NutritionWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "nutrition", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { NutritionView(entry: entry) }
                .anvilBackground()
                .widgetURL(DeepLink.url("open_nutrition"))
        }
        .configurationDisplayName(Copy.pick("Daily Nutrition", "Ernährung heute"))
        .description(Copy.pick("Calories, macros and water today.", "Kalorien, Makros und Wasser heute."))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct NutritionView: View {
    @Environment(\.widgetFamily) private var placedFamily
    /// Set when the view is drawn outside a widget
    var drawnFamily: WidgetFamily?
    private var family: WidgetFamily { drawnFamily ?? placedFamily }
    let entry: AnvilEntry

    var body: some View {
        let day = entry.day
        let left = day.caloriesTarget - day.calories
        VStack(alignment: .leading, spacing: 6) {
            Heading(text: Copy.pick("Nutrition", "Ernährung")) {
                if family != .systemSmall {
                    HStack(spacing: 4) {
                        Image(systemName: "drop.fill").foregroundStyle(Color.water).imageScale(.small)
                        Text(Copy.water(day, entry.snapshot.waterUnit)).monospacedDigit()
                    }
                }
            }
            Spacer(minLength: 0)
            Hero(
                value: Copy.whole(abs(left)),
                label: left >= 0 ? Copy.pick("kcal left", "kcal übrig") : Copy.pick("kcal over", "kcal drüber"),
                color: left >= 0 ? .chalk : .over,
                detail: family == .systemSmall ? "" : "\(Copy.whole(day.calories)) / \(Copy.whole(day.caloriesTarget))"
            )
            Bar(value: day.calories, target: day.caloriesTarget, color: left >= 0 ? .ember : .over, height: 6)
            Spacer(minLength: 0)
            if family == .systemSmall {
                VStack(spacing: 2) {
                    row("Protein", day.protein, day.proteinTarget)
                    row(Copy.pick("Carbs", "Kohlenh."), day.carbs, day.carbsTarget)
                    row(Copy.pick("Fat", "Fett"), day.fat, day.fatTarget)
                }
            } else {
                HStack(alignment: .bottom, spacing: 12) {
                    macro("Protein", day.protein, day.proteinTarget, .protein)
                    macro(Copy.pick("Carbs", "Kohlenh."), day.carbs, day.carbsTarget, .carbs)
                    macro(Copy.pick("Fat", "Fett"), day.fat, day.fatTarget, .fat)
                    Link(destination: DeepLink.url("quick_food")) { Pill(text: Copy.pick("+ Meal", "+ Essen"), fill: .ember).fixedSize() }
                }
            }
        }
    }

    private func amount(_ value: Double, _ target: Double) -> Text {
        Text(Copy.whole(value)).fontWeight(.semibold) + Text(" / \(Copy.whole(target))g").foregroundColor(.chalkMuted)
    }

    private func row(_ name: String, _ value: Double, _ target: Double) -> some View {
        HStack {
            Text(name).foregroundStyle(Color.chalkMuted)
            Spacer(minLength: 4)
            amount(value, target).monospacedDigit().foregroundStyle(Color.chalk)
        }
        .font(.caption2).lineLimit(1).minimumScaleFactor(0.8)
    }

    private func macro(_ name: String, _ value: Double, _ target: Double, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(name).font(.caption2).foregroundStyle(Color.chalkMuted)
            amount(value, target).font(.caption).monospacedDigit()
                .foregroundStyle(Color.chalk).lineLimit(1).minimumScaleFactor(0.7)
            Bar(value: value, target: target, color: color, height: 4)
        }
    }
}

// MARK: Quick actions

struct QuickActionsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "quick_actions", provider: AnvilProvider()) { entry in
            SignedIn(entry: entry) { QuickActionsView(entry: entry) }
                .anvilBackground()
                .widgetURL(DeepLink.url("open_workout"))
        }
        .configurationDisplayName(Copy.pick("Quick Actions & Streak", "Schnellzugriff & Serie"))
        .description(Copy.pick("Start a workout or log a meal.", "Training starten oder Mahlzeit eintragen."))
        .supportedFamilies([.systemMedium])
    }
}

struct QuickActionsView: View {
    let entry: AnvilEntry

    var body: some View {
        let month = entry.month
        let left = entry.day.caloriesTarget - entry.day.calories
        let count = month.workoutCount
        let figures = [
            Figure(value: "\(month.streak)", label: Copy.streak(month), size: 24),
            Figure(value: "\(count)", label: Copy.pick("workout\(count == 1 ? "" : "s") this month", "Workout\(count == 1 ? "" : "s") im Monat"), size: 24),
            Figure(value: Copy.whole(abs(left)), label: left >= 0 ? Copy.pick("kcal left", "kcal übrig") : Copy.pick("kcal over", "kcal drüber"), size: 24),
        ]
        VStack(alignment: .leading, spacing: 0) {
            Heading(text: Copy.pick("Today", "Heute")) {
                Text(entry.date.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated)))
            }
            Spacer(minLength: 0)
            HStack {
                ForEach(figures.indices, id: \.self) { i in figures[i].frame(maxWidth: .infinity, alignment: .leading) }
            }
            Spacer(minLength: 0)
            HStack(spacing: 10) {
                Link(destination: DeepLink.url("start_workout")) { Pill(text: "+ Workout", fill: .ember) }
                Link(destination: DeepLink.url("quick_food")) { Pill(text: Copy.pick("+ Meal", "+ Essen")) }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}
