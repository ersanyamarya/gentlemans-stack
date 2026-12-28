# Harnesses

Copy the files for your stack into your project. The protocol they speak is in [SPEC.md](https://github.com/ersanyamarya/gentlemans-stack/blob/main/tools/capture/SPEC.md), section 6.

| Folder | Copy to | Then |
|---|---|---|
| `dart/` | `integration_test/` of a Flutter app | Change `capture_app.dart` for your app. `capture_harness_test.dart` stays as it is. |
| `rust/` | `src/` of a GPUI app, as a test-only module (`#[cfg(test)]`) | Write a `demo` module with a type `App` that implements `Demo`. |
| `swift/` | the test target of a native Mac app (SwiftUI or AppKit) | Write a type that conforms to `CaptureDemo`, and a test that calls `CaptureHarness.run` with it. List `steps: [open, wait, do]` and `args: [test, --filter, <your test>]` under `harness` in `capture.yaml`. |

The smallest harness in any language is in [`examples/harness`](../examples/harness).
