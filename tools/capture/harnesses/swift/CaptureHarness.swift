// The general part of a `capture.yaml` harness for a native Mac app: protocol version 1 of
// `@gentlemans-stack/capture`. Copy it into the app's test target and write a `CaptureDemo`. Nothing here knows the app.
//
// The harness draws the app's real views in its own windows and takes its own pictures, so it needs no Screen
// Recording permission. It runs the steps `open`, `wait` and `do`. A journey is filmed as numbered frames on the
// real clock: the app's animations play as they would for a user.

import AppKit
import ImageIO
import UniformTypeIdentifiers

/// What the app under capture has to say for itself.
@MainActor
protocol CaptureDemo {
    /// The names `do` can run.
    var actions: [String] { get }
    /// Builds the named view in a window of its own, or returns nil for a name it doesn't have. The harness shows
    /// the window, waits for the settle time and closes it. `size` is the device's size in points, when it has one.
    func window(_ name: String, size: CGSize?, stateDirectory: URL) async throws -> NSWindow?
    /// Work that needs the window on screen, such as choosing a tab. Called after `window`, before the settle time.
    func didShow(_ name: String, window: NSWindow) async throws
    /// Runs one `do` step on the view that is open.
    func perform(_ action: String) async throws
}

extension CaptureDemo {
    var actions: [String] { [] }
    func didShow(_ name: String, window: NSWindow) async throws {}
    func perform(_ action: String) async throws {}
}

/// A window that draws as the front window without taking focus from whatever you are doing.
final class CaptureWindow: NSWindow {
    override var isKeyWindow: Bool { true }
    override var isMainWindow: Bool { true }
    @objc(_hasActiveAppearance) func looksActive() -> Bool { true }
    @objc(_hasKeyAppearance) func looksKey() -> Bool { true }
    @objc(hasKeyAppearance) func looksKeyToo() -> Bool { true }
}

@MainActor
struct CaptureHarness {
    /// Frames per second of a journey (`film.fps` of the specification).
    private static let fps = 30

    private let demo: any CaptureDemo
    private let plan: Plan

    /// Runs every job of the plan in `CAPTURE_PLAN_FILE` in order, and stops at the first failure.
    /// Does nothing without a plan.
    static func run(_ demo: any CaptureDemo) async {
        let environment = ProcessInfo.processInfo.environment
        guard let file = environment["CAPTURE_PLAN_FILE"] else { return }
        let plan: Plan
        do {
            plan = try JSONDecoder().decode(Plan.self, from: Data(contentsOf: URL(filePath: file)))
        } catch {
            // Without a plan there is no run ID, so there is no event the tool would read.
            FileHandle.standardError.write(Data("capture harness: cannot read the plan: \(error)\n".utf8))
            return
        }
        let harness = CaptureHarness(demo: demo, plan: plan)
        if plan.protocol != 1 {
            return harness.report(Failure("bad-plan", "unknown protocol"), job: nil)
        }
        if environment["DEMO"] != "true" {
            return harness.report(Failure("not-demo", "DEMO is not \"true\""), job: nil)
        }
        NSApplication.shared.setActivationPolicy(.accessory)
        NSApp.finishLaunching()
        for job in plan.jobs {
            do {
                harness.say(try await harness.shoot(job))
            } catch let failure as Failure {
                return harness.report(failure, job: job.id)
            } catch {
                return harness.report(Failure("exception", "\(error)"), job: job.id)
            }
        }
        harness.say(["jobs": plan.jobs.count, "type": "done"])
    }

    private func shoot(_ job: Job) async throws -> [String: Any] {
        guard let stateDirectory = plan.stateDir else { throw Failure("bad-plan", "the plan has no stateDir") }
        let appearance = NSAppearance(named: job.theme == "dark" ? .darkAqua : .aqua)
        NSApp.appearance = appearance
        var window: NSWindow?
        defer { window?.close() }

        func open(_ name: String) async throws {
            window?.close()
            let state = URL(filePath: stateDirectory).appending(path: job.id)
            try FileManager.default.createDirectory(at: state, withIntermediateDirectories: true)
            let size = plan.device.size.map { CGSize(width: $0[0], height: $0[1]) }
            guard let next = try await demo.window(name, size: size, stateDirectory: state) else {
                throw Failure("unknown-open", "cannot open \"\(name)\"")
            }
            window = next
            next.appearance = appearance
            next.isReleasedWhenClosed = false
            next.center()
            next.orderFrontRegardless()
            try await demo.didShow(name, window: next)
        }

        do {
            try await open(job.open)
        } catch var failure as Failure {
            failure.step = -1
            throw failure
        }
        try await pause(job.settleMs)

        var film: Film?
        if job.type == "journey" {
            guard let directory = job.framesDir else { throw Failure("bad-plan", "the journey has no framesDir") }
            let scale = CGFloat(plan.device.scale ?? 2)
            if window?.backingScaleFactor != scale {
                throw Failure("shot-failed", "this screen draws at \(window?.backingScaleFactor ?? 0)x, the plan wants \(scale)x")
            }
            // A hosting view can resize its window to fit what is in it, and the video would take that shape.
            if let size = plan.device.size, let shown = window?.frame.size, shown != CGSize(width: size[0], height: size[1]) {
                throw Failure(
                    "shot-failed",
                    "the window is \(Int(shown.width)) x \(Int(shown.height)) points, the device is \(Int(size[0])) x \(Int(size[1]))"
                )
            }
            film = Film(directory: URL(filePath: directory))
            say(["job": job.id, "type": "journey-start"])
        }

        for (index, step) in job.steps.enumerated() {
            do {
                if let name = step.open {
                    try await open(name)
                } else if let action = step.`do` {
                    if !demo.actions.contains(action) {
                        let names = demo.actions.isEmpty ? "none" : demo.actions.joined(separator: ", ")
                        throw Failure("unknown-action", "no function \"\(action)\" in the harness; it has \(names)")
                    }
                    try await demo.perform(action)
                } else if let milliseconds = step.wait {
                    // A screen's waits take time too: a view may still be moving.
                    if film == nil {
                        try await pause(milliseconds)
                    } else if let window {
                        try await film!.roll(milliseconds, of: window)
                    }
                } else {
                    throw Failure("unsupported-step", "this harness runs open, wait and do")
                }
            } catch var failure as Failure {
                failure.step = index
                throw failure
            }
        }

        if let film {
            try await film.finish()
            return ["frames": film.frames, "job": job.id, "type": "journey-end"]
        }
        try await pause(job.waitMs ?? 0)
        guard let out = plan.outDir, let name = job.file, let window else { throw Failure("bad-plan", "the shot has no file") }
        let file = URL(filePath: out).appending(path: name)
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Self.write(try Self.image(of: window, shadow: true), to: file)
        return ["job": job.id, "type": "shot"]
    }

    /// The frames of the journey being filmed. Frame `n` is taken `n`/30 s after the first; the PNGs are written off
    /// the main thread, so that writing them does not slow the app down.
    private struct Film {
        let directory: URL
        private(set) var frames = 0
        private var milliseconds = 0
        private let start = ContinuousClock.now
        private var writes: [Task<Void, any Error>] = []

        init(directory: URL) {
            self.directory = directory
        }

        @MainActor
        mutating func roll(_ more: Int, of window: NSWindow) async throws {
            milliseconds += more
            // Rounded, as the tool counts them.
            let due = (milliseconds * CaptureHarness.fps + 500) / 1000
            while frames < due {
                try await Task.sleep(until: start + .milliseconds(frames * 1000 / CaptureHarness.fps), clock: .continuous)
                // Without the shadow, so that a window of 960 x 540 points gives 1920 x 1080.
                let image = try CaptureHarness.image(of: window, shadow: false)
                let file = directory.appending(path: String(format: "%06d.png", frames))
                writes.append(Task.detached { try CaptureHarness.write(image, to: file) })
                // Each waiting picture holds several megabytes.
                if writes.count > 8 {
                    try await writes.removeFirst().value
                }
                frames += 1
            }
        }

        func finish() async throws {
            for write in writes {
                try await write.value
            }
        }
    }

    private func pause(_ milliseconds: Int) async throws {
        try await Task.sleep(for: .milliseconds(milliseconds))
    }

    /// The window server's own rendering of one of our windows, which needs no Screen Recording permission.
    /// The function is gone from the SDK but not from the system.
    private static func image(of window: NSWindow, shadow: Bool) throws -> CGImage {
        typealias Grab = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
        let onlyThisWindow: UInt32 = 1 << 3
        let ignoreFraming: UInt32 = 1 << 0
        let bestResolution: UInt32 = 1 << 3
        guard let symbol = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"),
            let image = unsafeBitCast(symbol, to: Grab.self)(
                .null, onlyThisWindow, UInt32(window.windowNumber), shadow ? bestResolution : bestResolution | ignoreFraming
            )?.takeRetainedValue()
        else { throw Failure("shot-failed", "the window server gave no picture of the window") }
        return image
    }

    private nonisolated static func write(_ image: CGImage, to file: URL) throws {
        guard let destination = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            throw Failure("shot-failed", "cannot write \(file.path)")
        }
        CGImageDestinationAddImage(destination, image, nil)
        if !CGImageDestinationFinalize(destination) {
            throw Failure("shot-failed", "cannot write \(file.path)")
        }
    }

    private func report(_ failure: Failure, job: String?) {
        var event: [String: Any] = ["code": failure.code, "message": String(failure.message.prefix(400)), "type": "error"]
        event["job"] = job
        event["step"] = failure.step
        say(event)
    }

    private func say(_ event: [String: Any]) {
        var event = event
        event["run"] = plan.run
        guard let json = try? JSONSerialization.data(withJSONObject: event, options: [.sortedKeys]) else { return }
        // One write, unbuffered: the tool reads the line as it arrives.
        FileHandle.standardOutput.write(Data("CAPTURE ".utf8) + json + Data("\n".utf8))
    }
}

private struct Failure: Error {
    let code: String
    let message: String
    var step: Int?

    init(_ code: String, _ message: String) {
        self.code = code
        self.message = message
    }
}

private struct Plan: Decodable {
    struct Device: Decodable {
        let scale: Double?
        let size: [Double]?
    }

    let device: Device
    let jobs: [Job]
    let outDir: String?
    let `protocol`: Int
    let run: String
    let stateDir: String?
}

private struct Job: Decodable {
    struct Step: Decodable {
        let `do`: String?
        let open: String?
        let wait: Int?
    }

    let file: String?
    let framesDir: String?
    let id: String
    let open: String
    let settleMs: Int
    let steps: [Step]
    let theme: String
    let type: String
    let waitMs: Int?
}
