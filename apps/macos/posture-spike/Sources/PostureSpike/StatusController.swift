import AppKit
import Foundation
import PostureKit

/// macOS menu-bar indicator — the "taskbar" equivalent on macOS.
///
/// The button shows a live state as a flat, solid-color SF Symbol (no glossy
/// emoji). The dropdown has a fixed structure whose dynamic lines are refreshed
/// in place — once when it opens and then on a 1s timer *while it stays open*
/// (scheduled in `.common` mode so it fires during menu tracking).
///
/// Embodies the design research:
///   • gentlest ambient tier — a glyph, not forced blur
///   • the slouch cue only fires after *sustained* deviation, never a momentary lean
///   • an easy escape hatch — Pause ▸ (15 min / 1 hr / until resumed)
///   • distinct SHAPE per state + flat solid color (accessible for color-vision deficiency)
/// Runs as an `.accessory` app (no Dock icon), so it lives only in the menu bar.
final class StatusController: NSObject, NSMenuDelegate {
  private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
  private let onRecalibrate: () -> Void

  private let sampleInterval: TimeInterval
  private let historyWindow: TimeInterval = 10 * 60  // keep 10 min in memory
  private let summaryWindow: TimeInterval = 5 * 60  // summarize the last 5 min
  private let nudgeAfter: TimeInterval = 30  // sustained bad posture before we'd nudge

  private var history: [(at: Date, sample: PostureSample)] = []
  private var calibrated = false

  // Session tallies (never trimmed) for the "This session" rollup.
  private let sessionStart = Date()
  private var goodCount = 0
  private var mildCount = 0
  private var poorCount = 0
  private var awayCount = 0

  // Sustained-deviation gate: when the current continuous bad run started.
  private var badStreakStart: Date?

  // Pause state (the escape hatch).
  private var pausedUntil: Date?
  private var pausedIndefinitely = false

  // Fixed menu structure — dynamic items are updated in place by refresh().
  private let menu = NSMenu()
  private let nowDetail = NSMenuItem()
  private let nowStreak = NSMenuItem()
  private let summary1 = NSMenuItem()
  private let summary2 = NSMenuItem()
  private let session1 = NSMenuItem()
  private let session2 = NSMenuItem()
  private var recentItems: [NSMenuItem] = []
  private let pauseParent = NSMenuItem(title: "Pause monitoring", action: nil, keyEquivalent: "")
  private var refreshTimer: Timer?

  private let clock: DateFormatter = {
    let formatter = DateFormatter()
    formatter.dateFormat = "HH:mm:ss"
    return formatter
  }()

  init(sampleInterval: TimeInterval, onRecalibrate: @escaping () -> Void) {
    self.sampleInterval = sampleInterval
    self.onRecalibrate = onRecalibrate
    super.init()

    statusItem.button?.imagePosition = .imageLeading
    statusItem.button?.image = symbolImage("circle.dashed", .tertiaryLabelColor)
    buildMenu()
    statusItem.menu = menu
  }

  /// Called on the main thread once per sample.
  func update(_ sample: PostureSample, calibrated: Bool) {
    self.calibrated = calibrated
    let now = Date()

    // Auto-resume from a timed pause.
    if let until = pausedUntil, now >= until {
      pausedUntil = nil
    }

    if isPaused(now) {
      setButton(symbol: "pause.fill", color: .tertiaryLabelColor, showArrow: false)
      return
    }

    history.append((now, sample))
    history.removeAll { $0.at < now.addingTimeInterval(-historyWindow) }
    tally(sample)

    // Sustained-deviation gate: track the current continuous bad run.
    let bad = sample.present && (sample.status == .mild || sample.status == .poor)
    if bad {
      if badStreakStart == nil {
        badStreakStart = now
      }
    } else {
      badStreakStart = nil
    }

    let gated = badStreakStart.map { now.timeIntervalSince($0) >= nudgeAfter } ?? false
    if sample.present {
      setButton(symbol: symbol(for: sample.status), color: color(for: sample.status), showArrow: gated)
    } else {
      setButton(symbol: "circle.dashed", color: .tertiaryLabelColor, showArrow: false)
    }
  }

  // MARK: - Menu structure (built once) + live refresh

  private func buildMenu() {
    menu.autoenablesItems = false
    menu.delegate = self

    menu.addItem(header("Now"))
    menu.addItem(disabled(nowDetail))
    menu.addItem(disabled(nowStreak))

    menu.addItem(.separator())
    menu.addItem(header("Last 5 minutes"))
    menu.addItem(disabled(summary1))
    menu.addItem(disabled(summary2))

    menu.addItem(.separator())
    menu.addItem(header("This session"))
    menu.addItem(disabled(session1))
    menu.addItem(disabled(session2))

    menu.addItem(.separator())
    menu.addItem(header("Recent"))
    for _ in 0..<6 {
      let item = disabled(NSMenuItem())
      recentItems.append(item)
      menu.addItem(item)
    }

    menu.addItem(.separator())
    menu.addItem(pauseParent)
    let recal = NSMenuItem(
      title: "Recalibrate to current posture", action: #selector(recalibrate), keyEquivalent: "c")
    recal.target = self
    menu.addItem(recal)
    let quit = NSMenuItem(
      title: "Quit posture spike", action: #selector(quit), keyEquivalent: "q")
    quit.target = self
    menu.addItem(quit)
  }

  func menuNeedsUpdate(_ menu: NSMenu) {
    refresh()
  }

  func menuWillOpen(_ menu: NSMenu) {
    refresh()
    // Fire during menu tracking, hence .common mode.
    let timer = Timer(timeInterval: 1.0, repeats: true) { [weak self] _ in
      self?.refresh()
    }
    RunLoop.main.add(timer, forMode: .common)
    refreshTimer = timer
  }

  func menuDidClose(_ menu: NSMenu) {
    refreshTimer?.invalidate()
    refreshTimer = nil
  }

  private func refresh() {
    let now = Date()

    if isPaused(now) {
      setText(nowDetail, "paused\(pauseSuffix(now))")
      nowStreak.isHidden = true
    } else if let current = history.last?.sample {
      setText(nowDetail, detail(for: current))
      if let start = badStreakStart {
        let seconds = now.timeIntervalSince(start)
        let gate = seconds >= nudgeAfter ? "  · would nudge now" : "  · nudge at \(mmss(nudgeAfter))"
        setText(nowStreak, "leaning in: \(mmss(seconds))\(gate)")
        nowStreak.isHidden = false
      } else {
        nowStreak.isHidden = true
      }
    } else {
      setText(nowDetail, "starting… no samples yet")
      nowStreak.isHidden = true
    }

    fill([summary1, summary2], with: summaryLines())
    fill([session1, session2], with: sessionLines())
    fill(recentItems, with: recentLines(limit: recentItems.count))

    pauseParent.title = isPaused(now) ? "Paused" : "Pause monitoring"
    pauseParent.submenu = pauseSubmenu(now)
  }

  /// Set each item's text from `lines`; hide the trailing items with no line.
  private func fill(_ items: [NSMenuItem], with lines: [String]) {
    for (index, item) in items.enumerated() {
      if index < lines.count {
        setText(item, lines[index])
        item.isHidden = false
      } else {
        item.isHidden = true
      }
    }
  }

  // MARK: - Pause (the escape hatch)

  private func isPaused(_ now: Date) -> Bool {
    if pausedIndefinitely {
      return true
    }
    if let until = pausedUntil, now < until {
      return true
    }
    return false
  }

  private func pauseSuffix(_ now: Date) -> String {
    if pausedIndefinitely {
      return " (until you resume)"
    }
    if let until = pausedUntil {
      return " until \(clock.string(from: until))"
    }
    return ""
  }

  private func pauseSubmenu(_ now: Date) -> NSMenu {
    let submenu = NSMenu()
    submenu.autoenablesItems = false
    if isPaused(now) {
      submenu.addItem(action("Resume now", #selector(resume)))
    } else {
      submenu.addItem(action("For 15 minutes", #selector(pause15)))
      submenu.addItem(action("For 1 hour", #selector(pause60)))
      submenu.addItem(action("Until I resume", #selector(pauseIndefinitely_)))
    }
    return submenu
  }

  private func pause(minutes: Int) {
    pausedIndefinitely = false
    pausedUntil = Date().addingTimeInterval(Double(minutes) * 60)
    setButton(symbol: "pause.fill", color: .tertiaryLabelColor, showArrow: false)
  }

  @objc private func pause15() { pause(minutes: 15) }
  @objc private func pause60() { pause(minutes: 60) }

  @objc private func pauseIndefinitely_() {
    pausedIndefinitely = true
    pausedUntil = nil
    setButton(symbol: "pause.fill", color: .tertiaryLabelColor, showArrow: false)
  }

  @objc private func resume() {
    pausedIndefinitely = false
    pausedUntil = nil
  }

  // MARK: - Menu-bar button (flat solid-color SF Symbols)

  private func setButton(symbol: String, color: NSColor, showArrow: Bool) {
    guard let button = statusItem.button else {
      return
    }
    button.image = symbolImage(symbol, color)
    button.title = showArrow ? " ↓" : ""
  }

  private func symbolImage(_ symbol: String, _ color: NSColor) -> NSImage? {
    let config = NSImage.SymbolConfiguration(pointSize: 12, weight: .semibold)
      .applying(NSImage.SymbolConfiguration(paletteColors: [color]))
    let image = NSImage(systemSymbolName: symbol, accessibilityDescription: symbol)?
      .withSymbolConfiguration(config)
    image?.isTemplate = false  // keep the solid color instead of system-tinting
    return image
  }

  private func symbol(for status: PostureStatus) -> String {
    switch status {
    case .good: return "circle.fill"
    case .mild: return "triangle.fill"
    case .poor: return "square.fill"
    case .absent: return "circle.dashed"
    }
  }

  private func color(for status: PostureStatus) -> NSColor {
    switch status {
    case .good: return .systemGreen
    case .mild: return .systemOrange
    case .poor: return .systemRed
    case .absent: return .tertiaryLabelColor
    }
  }

  // MARK: - Content

  private func detail(for sample: PostureSample) -> String {
    if !sample.present {
      return "no face in frame"
    }
    let calibrating = calibrated ? "" : " · calibrating…"
    return "\(sample.status.rawValue) · neckΔ \(fmt(sample.neckDeviation)) · "
      + "dist \(fmt(sample.screenDistanceRatio, 2)) · tilt \(deg(sample.headTiltDegrees))\(calibrating)"
  }

  private func summaryLines() -> [String] {
    let cutoff = Date().addingTimeInterval(-summaryWindow)
    let window = history.filter { $0.at >= cutoff }.map { $0.sample }
    guard !window.isEmpty else {
      return ["collecting…"]
    }
    let total = window.count
    let good = window.filter { $0.present && $0.status == .good }.count
    let mild = window.filter { $0.present && $0.status == .mild }.count
    let poor = window.filter { $0.present && $0.status == .poor }.count
    let away = window.filter { !$0.present }.count
    let slouchSeconds = Double(mild + poor) * sampleInterval
    let worst = window.compactMap { $0.neckDeviation }.max()

    return [
      distribution(good: good, mild: mild, poor: poor, away: away, total: total),
      "leaning \(mmss(slouchSeconds)) · worst \(fmt(worst)) · \(total) samples",
    ]
  }

  private func sessionLines() -> [String] {
    let total = goodCount + mildCount + poorCount + awayCount
    guard total > 0 else {
      return ["collecting…"]
    }
    return [
      distribution(good: goodCount, mild: mildCount, poor: poorCount, away: awayCount, total: total),
      "since \(clock.string(from: sessionStart))",
    ]
  }

  private func recentLines(limit: Int) -> [String] {
    return history.suffix(limit).reversed().map { entry in
      let sample = entry.sample
      let icon = sample.present ? glyph(for: sample.status) : glyph(for: .absent)
      let value = sample.present ? fmt(sample.neckDeviation) : "away"
      return "\(clock.string(from: entry.at))  \(icon) \(value)"
    }
  }

  // MARK: - Formatting helpers

  private func distribution(good: Int, mild: Int, poor: Int, away: Int, total: Int) -> String {
    func pct(_ n: Int) -> Int {
      return Int((Double(n) / Double(total) * 100).rounded())
    }
    return "\(glyph(for: .good)) \(pct(good))%  \(glyph(for: .mild)) \(pct(mild))%  "
      + "\(glyph(for: .poor)) \(pct(poor))%  \(glyph(for: .absent)) \(pct(away))%"
  }

  private func tally(_ sample: PostureSample) {
    guard sample.present else {
      awayCount += 1
      return
    }
    switch sample.status {
    case .good: goodCount += 1
    case .mild: mildCount += 1
    case .poor: poorCount += 1
    case .absent: awayCount += 1
    }
  }

  // Flat geometric glyphs (not glossy emoji), colored with solid system colors
  // via setText(). Distinct SHAPE per state so it reads without color too.
  private func glyph(for status: PostureStatus) -> String {
    switch status {
    case .good: return "●"  // circle
    case .mild: return "▲"  // triangle
    case .poor: return "■"  // square
    case .absent: return "○"  // hollow circle
    }
  }

  private func glyphColor(_ character: Character) -> NSColor? {
    switch character {
    case "●": return .systemGreen
    case "▲": return .systemOrange
    case "■": return .systemRed
    case "○": return .tertiaryLabelColor
    default: return nil
    }
  }

  private func header(_ text: String) -> NSMenuItem {
    let item = NSMenuItem(title: text, action: nil, keyEquivalent: "")
    item.attributedTitle = NSAttributedString(
      string: text,
      attributes: [.font: NSFont.boldSystemFont(ofSize: NSFont.smallSystemFontSize)])
    item.isEnabled = false
    return item
  }

  private func disabled(_ item: NSMenuItem) -> NSMenuItem {
    item.isEnabled = false
    return item
  }

  /// Monospaced line with any status glyph tinted its solid color.
  private func setText(_ item: NSMenuItem, _ text: String) {
    let attributed = NSMutableAttributedString(
      string: text,
      attributes: [
        // monospaced *digits* (proportional letters) → aligned numbers but far
        // narrower than full monospace; small size keeps the menu compact.
        .font: NSFont.monospacedDigitSystemFont(ofSize: 11, weight: .regular),
        .foregroundColor: NSColor.labelColor,
      ])
    var utf16Offset = 0
    for character in text {
      let length = String(character).utf16.count
      if let color = glyphColor(character) {
        attributed.addAttribute(
          .foregroundColor, value: color, range: NSRange(location: utf16Offset, length: length))
      }
      utf16Offset += length
    }
    item.attributedTitle = attributed
  }

  private func action(_ title: String, _ selector: Selector) -> NSMenuItem {
    let item = NSMenuItem(title: title, action: selector, keyEquivalent: "")
    item.target = self
    return item
  }

  private func fmt(_ value: Double?, _ digits: Int = 3) -> String {
    guard let value else {
      return "--"
    }
    return String(format: "%+.\(digits)f", value)
  }

  private func deg(_ value: Double?) -> String {
    guard let value else {
      return "--"
    }
    return String(format: "%+.0f°", value)
  }

  private func mmss(_ seconds: Double) -> String {
    let whole = Int(seconds.rounded())
    return String(format: "%d:%02d", whole / 60, whole % 60)
  }

  @objc private func recalibrate() {
    onRecalibrate()
  }

  @objc private func quit() {
    NSApp.terminate(nil)
  }
}
