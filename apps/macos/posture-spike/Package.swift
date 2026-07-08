// swift-tools-version: 5.9
import PackageDescription

// POC package. Split into a reusable analysis library (PostureKit) and a
// throwaway terminal runner (PostureSpike) so the part worth keeping later —
// the Vision analysis — is already isolated from the camera/UI wiring.
let package = Package(
  name: "posture-spike",
  platforms: [.macOS(.v13)],
  targets: [
    .target(name: "PostureKit"),
    .executableTarget(
      name: "PostureSpike",
      dependencies: ["PostureKit"]
    ),
  ]
)
