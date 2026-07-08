import AVFoundation
import AppKit
import Foundation
import PostureKit
import Vision

// Posture spike entry point.
//
// Runs as a menu-bar (.accessory) app: a live posture indicator in the macOS
// menu bar, plus a terminal readout. No image is ever written to disk — only
// derived numbers, appended to JSONL matching PostureKit's `PostureSample`.

let sampleInterval: TimeInterval = 2.0
let analyzer = PostureAnalyzer()
let isoFormatter = ISO8601DateFormatter()
let encoder = JSONEncoder()
// Written to Application Support so it works whether launched from the terminal
// or as a bundled app (a bundle's working directory is "/", not writable).
let outputURL: URL = {
  let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("CuewisePostureSpike", isDirectory: true)
  try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
  return base.appendingPathComponent("posture-samples.jsonl")
}()

// Held for the process lifetime so the capture session isn't deallocated.
var camera: CameraSession?

func writeStdErr(_ text: String) {
  FileHandle.standardError.write(Data(text.utf8))
}

func appendSample(_ sample: PostureSample) {
  guard var line = try? encoder.encode(sample) else {
    return
  }
  line.append(0x0A)  // newline
  if let handle = try? FileHandle(forWritingTo: outputURL) {
    handle.seekToEndOfFile()
    handle.write(line)
    try? handle.close()
  } else {
    try? line.write(to: outputURL)
  }
}

func format(_ value: Double?, digits: Int = 3) -> String {
  guard let value else {
    return "  --  "
  }
  return String(format: "%+.\(digits)f", value)
}

func render(_ sample: PostureSample) {
  if !sample.present {
    print("· no face in frame")
    return
  }
  let tag: String
  switch sample.status {
  case .good: tag = "GOOD"
  case .mild: tag = "MILD"
  case .poor: tag = "POOR"
  case .absent: tag = "----"
  }
  let calibrating = analyzer.isCalibrated ? "" : "  (calibrating…)"
  print(
    "[\(tag)] distance=\(format(sample.screenDistanceRatio)) "
      + "neckΔ=\(format(sample.neckDeviation)) "
      + "tilt=\(format(sample.headTiltDegrees, digits: 1))°\(calibrating)"
  )
}

func printBanner() {
  print(
    """
    ─────────────────────────────────────────────────────────────
     Cuewise posture spike — on-device, no image ever leaves RAM
     Look top-right in your menu bar for the posture indicator.
       ● good (green)   ▲ ease up (orange)   ■ sit back (red)   ↓ leaning in
     Sit how you'd like to sit; a baseline auto-captures after a
     few readings. Then lean in / look down to watch it react.
     Use the menu-bar dropdown to recalibrate or quit.
     Samples appended to: \(outputURL.path)
    ─────────────────────────────────────────────────────────────
    """
  )
}

func startCapture(updating controller: StatusController) {
  let session = CameraSession(sampleInterval: sampleInterval) { observation in
    let sample = analyzer.ingest(observation, at: isoFormatter.string(from: Date()))
    appendSample(sample)
    DispatchQueue.main.async {
      controller.update(sample, calibrated: analyzer.isCalibrated)
      render(sample)
    }
  }
  do {
    try session.start()
  } catch {
    writeStdErr("Failed to start camera: \(error)\n")
    NSApp.terminate(nil)
    return
  }
  camera = session
}

// --- Main-thread setup: menu-bar app + camera permission ------------------
let app = NSApplication.shared
app.setActivationPolicy(.accessory)  // menu-bar only, no Dock icon

let controller = StatusController(sampleInterval: sampleInterval, onRecalibrate: {
  let ok = analyzer.calibrate()
  print(ok ? "→ recalibrated to your current posture" : "→ not enough data to calibrate yet")
})

printBanner()

AVCaptureDevice.requestAccess(for: .video) { granted in
  guard granted else {
    writeStdErr(
      """
      Camera permission denied.
      Grant it to your terminal app in:
        System Settings → Privacy & Security → Camera
      then run again.

      """
    )
    DispatchQueue.main.async { NSApp.terminate(nil) }
    return
  }
  DispatchQueue.main.async { startCapture(updating: controller) }
}

app.run()
