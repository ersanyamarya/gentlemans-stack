# Capture tool and setup skill plan

A new npm package, `@gentlemans-stack/capture`, takes screenshots and user journey videos of any app from one `capture.yaml`,
on made-up data. A new skill in agentry-labs finds a project's apps and stacks, agrees the demo data, screens and videos with the
user, and sets the tool up. After that, changing the yaml and running one command again needs no AI.

When every phase is done this works for Flutter, Rust GPUI, web, terminal apps, native iOS, native Android, React Native and
native macOS. The skill is usable from Phase 8 with the first two; each later phase adds one stack and can be dropped.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) when its check passes. The tick goes in the same
  commit as the work, if the user asks for a commit.
- **Harness:** OpenCode running Claude Code.
- **Branching:** gentlemans-stack work goes on `feat/capture-tool`, cut from `main` after 1.4 was merged (pull request 58). The
  other repos stay on the branch they are already on. 1.4 is merged and not released. From Phase 2 `brand-assets` depends on the
  new package, so release 1.4 from a commit before this branch merges, or wait until Phase 7.
- **Each of these needs the user's explicit yes, every time:** a commit, a push, a tag, an npm publish, an install (Maestro, VHS,
  a simulator or emulator image, a browser), and a model-cost run such as `pnpm eval:skills`. A yes covers that one action.
  Publishing to npm is never automatic.
- **SquadCred: never commit.** Leave the changes in the working tree; the user reviews them first. It already has three modified
  docs files that are not ours: do not touch them.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - *Phase 0, the format and protocol spec:* every driver, native harness and the skill builds on it, and a wrong rule spreads
    silently into six languages.
  - *Phase 3, SquadCred's demo switch:* it signs in without a password and replaces the live API address, so a mistake could reach
    real accounts or ship in a store build, and the screenshots would still look right.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). `claude-agent/sonnet`
  rows run inline.
- **`claude-agent/haiku` and `claude-agent/opus` rows run as subagents** (the `subagent` tool's `model` parameter takes the same
  string). The brief must stand alone: task row, files, "Done when" check and, for `claude-agent/opus`, its reason. The coordinator
  reviews the diff, runs the repo's test command (see Ground rules), then ticks the box.
- **Batch:** consecutive `claude-agent/haiku` rows on nearby files go to one subagent; a lone one-file row runs inline. Subagents on
  the same files run one after another.
- A task runs in its own session only if the user wants to steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".
- **Dropping phases:** Phases 9 to 13 depend on Phases 0 to 8 and not on each other, with one exception: Phase 12 reuses the Maestro
  driver from Phase 11. If 11 is dropped, its first two tasks move to 12.

## The format

This is the draft from 2026-12-26. Phase 0 turned it into [`tools/capture/SPEC.md`](../tools/capture/SPEC.md) on 2026-12-27, where exact keys, errors and the protocol live; Phase 4 freezes it. There is one `capture.yaml` per app: in the app's folder in a monorepo, or at the root of a single-app project.

| Key | Meaning |
|---|---|
| `version` | Format version, `1`. |
| `app` | Name used in the output path. |
| `driver` | `flutter`, `harness`, `playwright` (web apps and browser extensions), `vhs` or `maestro`; Phase 14 adds `vscode` and `electron`. `harness` runs a command in the project that speaks the harness protocol: GPUI, native macOS and anything unusual. |
| `output` | Output folder, from the project root. Default `dist/<app>`. |
| `demo` | How the demo data gets in: `method` (`storage`, `backend` or `fakes`), `appId`, `defines`, `env`, `services` to start and stop, `wipesAppData`. |
| `devices` | Named targets. The names `iphone`, `ipad`, `duo`, `duo-closed` and `macos` are the ones `brand-assets` reads. |
| `themes` | `light`, `dark` or both. |
| `screens` | One screenshot each per device and theme: `name`, `open`, optional `steps`, `waitMs`, `devices`, `themes`, `sameAs`, `sameInThemes`. |
| `journeys` | One video tour each: `name`, `steps` (the first is `open`, run before filming), and `outputs`, a list of profile, device and theme. |
| `profiles` | The project's own video formats. Built-in ones can be used by name or extended. |

**Steps** are the same words in every driver: `open`, `tap`, `type`, `press`, `scroll`, `wait` (ms), `waitFor`, and `do` (a named
function in the project's harness, for the unusual step). A target is `id`, `text` or `label`, plus `nth` when several match. A
driver that cannot do a step says so when the yaml is checked, before anything runs. **A target that is not found fails the run.**

**Video formats are the project's choice.** The tool ships presets (`app-store-iphone`, `app-store-mac`, `web-clip`, `gif`) and a
project adds its own under `profiles`. One journey can have several outputs; it is filmed once per device and theme, then encoded
once per profile.

### Example: SquadCred (Flutter, own backend)

```yaml
version: 1
app: squadcred-mobile
driver: flutter
demo:
  method: backend
  defines: { API_BASE_URL: "http://localhost:3001/api", AUTH_EMULATOR: "true", DEMO: "true" }
  services:
    - command: node scripts/test-stack.mjs --demo
      ready: { log: "Local test stack running" }
  wipesAppData: true
devices:
  iphone: { kind: ios-simulator }
  macos: { kind: mac-window, size: [1440, 900] }
themes: [light, dark]
screens:
  - { name: home, open: / }
  - { name: squads, open: /squads }
  - { name: exercises, open: /exercises, waitMs: 3000 }
journeys:
  - name: tour
    steps:
      - open: /
      - wait: 2000
      - tap: { text: Squads }
      - wait: 2500
      - open: /exercises
      - scroll: { by: 420 }
      - wait: 2500
    outputs:
      - { profile: app-store-iphone, device: iphone, theme: dark }
      - { profile: readme-clip, device: iphone, theme: light }
profiles:
  readme-clip: { extends: web-clip, width: 480, maxSeconds: 12 }
```

The tour above is shortened: a real `app-store-iphone` journey must last 15 to 30 seconds or the run fails.

### Example: nearsocket (Rust GPUI, local files)

```yaml
version: 1
app: nearsocket
driver: harness
output: target/capture
harness:
  command: cargo test -p nearsocket-app capture_harness -- --ignored --nocapture --test-threads=1
demo:
  method: storage
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [500, 760], scale: 2 }
themes: [light]
screens:
  - { name: home, open: home }
  - { name: requests, open: requests }
  - { name: privacy, open: privacy }
journeys:
  - name: tour
    steps:
      - open: home
      - wait: 1500
      - tap: { id: nav-requests }
      - wait: 2000
      - press: cmd-3
      - wait: 1500
    outputs:
      - { profile: web-clip, device: window, theme: light }
```

### Output

```text
<output>/captures/<device>/<screen>.png          light
<output>/captures/<device>/dark/<screen>.png     dark
<output>/captures/index.json                     what was made, sizes, when, tool version
<output>/videos/<journey>/<profile>.<ext>        one file per output
```

This keeps the layout `brand-assets` already reads, instead of `captures/<device>/<theme>/<screen>.png`. `captureDir` in
`tools/brand-assets/lib/context.ts` and `requireCaptures` in `lib/captures.ts` feed the store, website and YouTube images, and
version 1.3.0 is on npm: a `light/` folder would break them and gain nothing. An app with only a dark theme still writes to `dark/`.

### Harness protocol

The tool writes the plan (screens, journeys, theme, device, output folder) as JSON. `flutter` passes it as the `CAPTURE_PLAN` define;
`harness` passes a file path in `CAPTURE_PLAN_FILE`. The harness answers with lines that contain `CAPTURE ` and one JSON object:
`shot`, `journey-start`, `journey-end`, `error` and `done`. On `error`, a timeout or an exit without `done`, the tool stops the
process and fails. It must do the stopping itself: a failed `expect` leaves `flutter drive` hanging.

## Ground rules

- **gentlemans-stack:** the package is `tools/capture` (Nx project `capture`, tag `publish:npm`), with source in `src/` so
  `scripts/release/build-package.mjs` can build it. TypeScript, factory functions and no classes, sorted object keys, tabs, `type` not
  `interface`. Dependencies go through the pnpm catalog and the root `devDependencies`. Look for a generator before copying files.
- **Checks in gentlemans-stack:** `pnpm fix`, `pnpm nx test capture`, `pnpm typecheck`, `pnpm check:mutations`, and `pnpm verify` before a
  phase is called done. After docs changes run `node scripts/checks/docs-lint.mjs`; after changes in `scripts/`, `pnpm test:scripts`.
  Never lower a coverage minimum.
- **Checks elsewhere:** SquadCred: `pnpm nx run squadcred-mobile:analyze` and `pnpm nx run squadcred-mobile:test`. nearsocket: `cargo test`,
  `cargo clippy --all-targets` and `cargo fmt --check`. agentry-labs: `node skills/skill-architect/scripts/validate.mjs skills/*/` and
  `node scripts/check-bundles.mjs`.
- **Tests never need a device.** Commands (`xcrun`, `adb`, `ffmpeg`, `flutter`) go through one injected runner, so unit tests check the
  arguments and the failure paths. Real runs are the "Done when" checks.
- **Demo data:** made up, with dates relative to today. `DEMO=true` is a compile-time switch, never a setting. Demo builds use their own app
  ID where that is possible, otherwise a simulator kept for captures.
- **Safety:** when `wipesAppData` is true the tool names the device and checks its app ID; on this Mac it refuses an ID that already has data a
  capture did not create. Physical devices are out of scope and always refused; `--allow-physical` is reserved and errors. It never boots,
  erases or installs a simulator or emulator by itself. It never puts secrets in `capture.yaml` or in its output.
- **Never pass quietly:** a missing element, a missing file, a blank image, two screens with the same picture, or light and dark being the
  same all fail with the screen's name. A screen that is meant to repeat says so in the yaml.
- **Facts checked on 2026-12-26:** Flutter, Xcode 27.2, adb, ffmpeg, scrcpy, xcodegen, cargo and Java 17 are here; Maestro, VHS and `ttyd`
  are not. The only Android emulator is `nearpane_tv`. App Store previews: 15 to 30 s, iPhone 886x1920 or 1920x886, Mac 1920x1080, at most
  30 fps, H.264, stereo AAC, at most 500 MB.
- **Look up before coding** (Context7): Maestro's command docs and artifact folder, VHS tape syntax, Playwright's `page.screencast`, and
  the `yaml` package.

## Phase 0: Settle the biggest risk and the format

**Value:** We know whether GPUI can make video offscreen, and every later task has one written format to build on.
**Done when:** `~/ws/aryantriki/hello-gpui/target/capture-spike/` holds a 2x PNG and a 10-second MP4 (or the log says why not), the Decisions log records "frames" or "window recording" with the measured numbers, and `tools/capture/SPEC.md` covers both examples above with no open question.

| Done | Task | Model |
|---|---|---|
| [x] | **hello-gpui (scratch repo, nothing is kept):** write an ignored test that opens a window with `HeadlessAppContext::with_platform`, the platform's real text system, `gpui_kit::assets::Assets` and `gpui_platform::current_headless_renderer`, sets scale 2 and saves one `capture_screenshot`. Use this context first because `VisualTestAppContext` drives the real macOS platform, which may refuse to run off the main thread, where Rust tests run. If headless fails, try `VisualTestAppContext` in a test target with `harness = false`. Compare the PNG with a window grab: fonts, icons and colours must match. | claude-agent/sonnet |
| [x] | **hello-gpui:** render 300 frames of a page with a scroll, a hover and an animation, moving time on by 1/30 s per frame, and join them with ffmpeg. Read `gpui-0.3.0/src/elements/animation.rs` to see which clock animations use: if it is the real clock, `advance_clock` will not move them. **Pass = the 10 s clip renders in under 2 minutes, motion plays at the right speed and no frame is blank.** Otherwise the fallback is decided: offscreen screenshots stay, and video films the real debug window with the macOS recorder from Phase 5. Log the verdict and numbers. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** write `tools/capture/SPEC.md`: every `capture.yaml` key with type, default and error text; the step words and target rules; which driver supports which step; the harness protocol with its version number, each event's fields, timeouts and how the tool stops a hung process; the output layout and `index.json`; the checks; the demo and device safety rules. Check it against `tools/brand-assets/lib/config.ts`, the three Dart harness templates, MQTIZER's `capture_test.dart` and `preview_test.dart`, and nearsocket's `crates/app/src/tests.rs`: each thing they do must be expressible or listed as a `do` function. | claude-agent/opus |

## Phase 1: The package runs any project's own harness

**Value:** Any project with a small script that follows the protocol gets checked screenshots from a yaml file.
**Done when:** `pnpm nx test capture` passes; running the tool on `tools/capture/examples/harness` writes light and dark PNGs and `index.json`; and removing an element, blanking a screen or repeating a picture in that example each makes it exit 1 with the screen's name.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** create `tools/capture` following `tools/brand-assets` and `tools/stack-scripts`: `package.json` (`@gentlemans-stack/capture`, the shared version, bin `stack-capture`), `project.json` with `typecheck`, `test` and `build` targets and the `publish:npm` tag, tsconfig, `vitest.config.mts` with an 80 % minimum, `README.md` with an `## API` section, `CHANGELOG.md`. Add `yaml` to the catalog and the root `devDependencies`; reuse `zod` and `sharp`. | claude-agent/haiku |
| [x] | **gentlemans-stack:** `src/lib/config.ts`: the Zod schema from `SPEC.md` and `loadConfig`, which reads the yaml and lists every problem at once with its path. Check unique names, known devices and profiles in outputs, `extends` chains, and steps the driver cannot do. Generate `schemas/capture.schema.json` the way `tools/brand-assets/schemas.ts` does, with a test that fails when it is stale. Test both examples from this plan. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/run-command.ts` (the injected runner, with line streaming, a timeout and stopping the whole process group) and `src/lib/protocol.ts` (writes the plan, reads `CAPTURE ` events anywhere in a line). Test an `error` event, a hang, an exit without `done` and a line that is not valid JSON. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/demo-services.ts`: start each `demo.services` command, wait for its `ready` log line or URL, and stop it on success, failure and Ctrl-C. Fail clearly when the service's port is already in use, so a capture never runs against someone else's server. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/checks.ts`: expected files exist, no image is a single colour, no two screens match in one device and theme, light differs from dark. Writes `captures/index.json`. Write to a temporary folder and swap it in only when all checks pass, so a failed run keeps the last good captures. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/drivers/harness.ts` and `src/cli.ts` with `run` (default), `check` (validate only, starts nothing) and `list`, plus `--app`, `--root`, `--device`, `--theme`, `--only <screen or journey>` (`--allow-physical` is reserved and errors). Export `runCapture` and the config types for `brand-assets`. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `examples/harness`: a `capture.yaml` and a short Node script that draws two screens with `sharp` in both themes and speaks the protocol. Use it as the end-to-end test. | claude-agent/haiku |

## Phase 2: Flutter screenshots, and brand-assets on top

**Value:** A stack Flutter app is captured from `capture.yaml`, and the store, website and YouTube images still work.
**Done when:** With an iPhone simulator booted, `pnpm nx run todo-mobile:capture` writes `home` and `design-tokens` in both themes under `dist/todo-mobile/captures/iphone/`; `pnpm nx run todo-mobile:store-assets` renders from them; an app that still has only a `capture` block in `brand-assets.config.json` works as before; `pnpm nx test nx-plugin` and `pnpm nx test brand-assets` pass.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** move `lib/simulator.ts` and `lib/mac-window.ts` from `tools/brand-assets` to `tools/capture/src/lib/devices/`, behind the injected runner, with tests. Only `tools/brand-assets/capture.ts` imports them. Add the device safety rule: a simulator is found by kind or name, and none booted is an error that names the boot command. | claude-agent/haiku |
| [x] | **gentlemans-stack:** `src/lib/drivers/flutter.ts`: port `driveSimulator` and `driveMac` from `tools/brand-assets/capture.ts`, passing `demo.defines` and the plan. Take the Mac window grab on a `shot` event. If the project has the old harness only (`integration_test/capture_test.dart`, with `CAPTURE_SHOT` and `CAPTURE OK`), send it the old plan format, screenshots only, and say how to upgrade. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** new Dart harness in `tools/nx-plugin/generators/mobile-app/files/integration_test/`: `capture_harness_test.dart.template` (all shared code: the protocol, the steps, a clock-based wait, an `error` event when a finder matches nothing) and `capture_app.dart.template` (the project's part: `startApp`, `isReady`, `openRoute`, `setTheme`, `captureActions`). Wait for `isReady` with a time limit instead of a fixed 3 seconds, because an async `main` cannot be awaited. Remove the two old templates and update `generator.spec.js`. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `tools/brand-assets`: `capture` calls `runCapture`; screens and devices come from the app's `capture.yaml` when it exists, else from the old `capture` block, which becomes optional. Fail when both exist. Keep the checks that cards and shots name real screens. Regenerate the JSON schema and add tests for all three cases. Add the workspace dependency with `pnpm add --workspace`, and confirm `scripts/build-npm.mjs` writes its real version. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** move `apps/todo-mobile` to the new harness and a `capture.yaml`. Make the generator write `capture.yaml`, call the capture package in the `capture` target and add it to the root `devDependencies` outside the stack. Update `stack-workspace.test-helper.js`, `outside-stack.spec.js`, and `init-project` if it renames or drops the app. | claude-agent/sonnet |

## Phase 3: SquadCred on demo data

**Value:** SquadCred's screens are captured with a believable made-up squad, without touching the live API or real accounts.
**Done when:** In SquadCred, the local tool path writes `home`, `squads` and `exercises` in both themes for iPhone and macOS; the service log shows only `localhost` calls; a build without `DEMO` behaves as before; analyze and tests pass; `git status` shows uncommitted changes only, ready for the user's review.

| Done | Task | Model |
|---|---|---|
| [x] | **squadcred:** `apps/squadcred-mobile/lib/core/demo/demo_mode.dart` with `kDemoMode = bool.fromEnvironment('DEMO')`. In demo mode only: `kApiBaseUrl` (`lib/data/api/api_providers.dart`) takes the `API_BASE_URL` define over `.env`; startup stops with a clear error unless the host is local and `AUTH_EMULATOR` is on; saved data and preferences are cleared; then it signs in as `ava@squadcred.test` through the emulator. The order in `main()` matters: `connectAuthEmulator` first. Tests: no define changes nothing, a live host is refused, and a build without `DEMO` never reaches the sign-in code. | claude-agent/opus |
| [x] | **squadcred:** give `scripts/test-stack.mjs` a `--demo` flag that uses its own state folder (`.local/demo-stack`), wiped on each run. Never reuse or reset `.local/test-stack`, which holds the user's own test data. Keep the final "Local test stack running" line, which the tool waits for. | claude-agent/sonnet |
| [x] | **squadcred:** `scripts/seed-demo.mjs`, run by `--demo` after the accounts exist: through the real API as Ava and Ben, create a named squad, routines, and sessions over the last weeks with dates counted back from today, so home, squads and exercises look used. Ask the user to confirm the names and the story first. | claude-agent/sonnet |
| [x] | **squadcred:** in demo mode, replace the `health` plugin with a fake source, so no permission dialog covers a screen and the numbers are made up. | claude-agent/sonnet |
| [x] | **squadcred:** add `integration_test` to `pubspec.yaml`, the new harness and driver, `capture_app.dart` (the router is `goRouter`; `isReady` is "signed in and past `/welcome`"; the theme follows the system once preferences are cleared) and `capture.yaml` from this plan without the journey. Move the screens out of `brand-assets.config.json` only once the installed `brand-assets` can read `capture.yaml`; until then keep that block and note it. | claude-agent/sonnet |
| [x] | **squadcred:** try a separate demo app ID (`app.squadcred.demo`) for iOS and macOS debug builds. If it needs a full flavor or its own Firebase registration, use a simulator kept for captures instead and log why. Do not register anything in live Firebase. | claude-agent/sonnet |

## Phase 4: nearsocket on the same format, then freeze it

**Value:** One yaml format is proven on two very different stacks, and nearsocket's window pictures no longer need screen recording permission.
**Done when:** In nearsocket the tool writes `home`, `requests` and `privacy` at 1000x1520 with no window on screen; a wrong element ID fails the run; `cargo test` and clippy pass; `SPEC.md` says "frozen, version 1" and both real `capture.yaml` files pass `check`.

| Done | Task | Model |
|---|---|---|
| [x] | **nearsocket:** `crates/app/src/demo.rs` (test builds only): write a temporary settings folder with the made-up requests now in `scripts/images.sh`, timed back from now, and an `Env` with no real programs, like `folder` and `open_with` in `tests.rs`. Never read the user's own settings folder. | claude-agent/sonnet |
| [x] | **nearsocket:** `crates/app/src/capture_harness.rs`: an ignored test that reads `CAPTURE_PLAN_FILE`, opens the window with the context chosen in Phase 0, and runs `open`, `tap` by element ID (`TestWindowExt::click`), `press`, `type`, `scroll`, `wait` and `waitFor`, saves PNGs and prints events. A missing ID gives an `error` event. Keep the reusable part apart from nearsocket's own pages, so the skill can copy it. New test-only crates need a `deny.toml` check. | claude-agent/sonnet |
| [x] | **nearsocket:** add `capture.yaml`, and replace the window section of `scripts/images.sh` with a call to the tool plus the copies to `docs/images` and `docs/case-study/images`. Leave the Chrome-made `hero` and `flow` pictures alone. Show the user old and new pictures side by side, because the new ones have no real title bar buttons. | claude-agent/haiku |
| [x] | **gentlemans-stack:** compare the two real yaml files and harnesses with `SPEC.md`, fix what did not fit, then mark version 1 frozen: later phases may add keys, never change or remove one. | claude-agent/sonnet |

## Phase 5: Journey videos for Flutter

**Value:** One journey in the yaml becomes an App Store preview and a website clip in the same run.
**Done when:** In SquadCred, the `tour` journey writes an iPhone 886x1920, 15 to 30 s, 30 fps H.264 file with stereo AAC, and a muted web clip, both confirmed by the tool's own `ffprobe` check; a renamed button in the journey fails the run; a 10 s journey with the App Store profile fails with a message about its length.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** `src/lib/video/profiles.ts` and `encode.ts`: the presets `app-store-iphone`, `app-store-mac`, `web-clip` (muted, fast start, plus a poster image) and `gif`, project profiles with `extends`, and the ffmpeg arguments from MQTIZER's `record-ios.ts`. Check the result with `ffprobe`: size, length, frame rate, codecs, file size. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/video/simulator-recorder.ts`: `simctl io recordVideo` between `journey-start` and `journey-end`, stopped with SIGINT and awaited, as in `record-ios.ts`. Trim the hold at the start so the clip begins on the first step. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `src/lib/video/mac-recorder.ts` for a Mac window. First test on this Mac which works: `screencapture -v` with a rectangle, or ffmpeg's screen input cropped to the window. Keep one and log the choice. It needs Screen Recording permission: check first and say how to grant it. This is also the GPUI fallback. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** journeys in the Flutter driver and the Dart harness: reset to the start, run steps on the real clock (a debug build pumps slower than 30 fps), one recording per device and theme, then every output from it. Add a journey to `apps/todo-mobile/capture.yaml`. | claude-agent/sonnet |
| [x] | **squadcred:** agree the tour and its outputs with the user, then add the journey to `capture.yaml`. Leave it uncommitted. | claude-agent/haiku |

## Phase 6: Journey videos for GPUI

**Value:** A Rust GPUI app gets a video from the same kind of yaml entry.
**Done when:** The nearsocket `tour` journey writes a web clip at 30 fps in which pages change at the times the yaml says, with no blank frame; running it twice gives the same length.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** *if Phase 0 chose frames:* `src/lib/video/frames.ts` joins a numbered PNG folder at a fixed rate into the same intermediate file the recorders make, and fails on gaps or blank frames. *If it chose window recording:* let the `harness` driver start a project command that opens the real window, and film it with `mac-recorder.ts`. | claude-agent/sonnet |
| [x] | **nearsocket:** journeys in `capture_harness.rs`: *frames:* step the clock by 1/30 s and save each frame, with a visible pointer or press mark on taps. *Window recording:* a `demo` cargo feature that opens the real window on the demo folder and runs the journey, off in every release build. Add the `tour` journey to `capture.yaml`. | claude-agent/sonnet |

## Phase 7: Ready to publish

**Value:** Any project, JavaScript or not, can run the tool with `npx` at a fixed version once the user publishes it.
**Done when:** `pnpm verify`, `pnpm test:scripts`, the pack and outside-project smokes and docs-lint pass; the packed tarball runs `check` and the example harness from an empty folder outside the repo; a dry run of the release plan lists the package; `brand-assets` renders a card for a Mac-only app outside `apps/`. Nothing is published without the user's yes.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** make `build-package.mjs` output work for this package: bin with a shebang, `schemas/`, `examples/`, and the reusable harness sources under `harnesses/` (Dart, Rust), copied from one source with a test that fails when they drift. Add it to the pack and outside-project smokes; `outside-smoke.mjs` treats `brand-assets` as a special case that must still hold now that it has a workspace dependency. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** write `docs/capture.md` (what it does, the yaml, demo data, adding a screen, a journey or a video format, permissions, failures) and list it in `apps/docs/site-pages.json`, `docs/architecture.md` and the docs table in `AGENTS.md`. Update `docs/generators.md`, `docs/adding-a-mobile-app.md`, the `yaml` entry in `docs/stack-tooling.md`, both package READMEs, changelogs, and the `capture` note in `docs/backlog.md`. | claude-agent/haiku |
| [x] | **gentlemans-stack:** let `tools/brand-assets` make store and website images for any app, inside the stack or not: the app can be in any folder, not only `apps/<name>/`, and the iPhone screenshot set is optional, so a Mac-only or web app can have cards. Update the JSON schema, README and tests; an existing stack app builds the same images as before. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** prepare the first publish and stop before it: rehearse with the local registry as `docs/ci-cd.md` describes, run `node scripts/release/first-publish.mjs` without flags, and give the user the exact commands for the release candidate. `capture` must be on npm before a `brand-assets` that depends on it. **The user publishes, or says yes to each command.** | claude-agent/sonnet |
| [ ] | **squadcred and nearsocket, after the user has published:** replace the local tool path with the pinned version: a `capture` target in SquadCred's `project.json`, `npx` in nearsocket's `scripts/images.sh`. | claude-agent/haiku |

## Phase 8: The setup skill

**Value:** In any project, "set up screenshots and videos for this app" leads to a working `capture.yaml`, demo mode and first capture, with the user deciding at each point.
**Done when:** `validate.mjs` reports no FAIL; `detect-surfaces.mjs` names the right apps and stacks in SquadCred, nearsocket, agentry-labs and gentlemans-stack; the skill run on a copy of a small Flutter app and on `hello-gpui` ends in a passing capture; after it, adding a screen to the yaml and running again needs no AI.

| Done | Task | Model |
|---|---|---|
| [x] | **agentry-labs, using only the skill-architect skill** (`~/.claude/skills/skill-architect/SKILL.md`): follow its steps 1 to 3 in Create mode and run `scaffold.mjs app-capture-setup --target skills`. Route each step to a script, a tool or the model, and read `image-artifact-setup` and `flutter-store-assets` so the three descriptions do not compete: this one captures the running app, `image-artifact-setup` composes store and social images. | claude-agent/sonnet |
| [x] | **agentry-labs, skill-architect step 4:** `scripts/detect-surfaces.mjs`: list each app, UI, TUI and website with its stack, folder and evidence, plus signs of where its data comes from (local storage, its own backend, hardware and permissions, outside services), as capped JSON. Standard library only. Test it on fixture folders and on the four real repos. | claude-agent/sonnet |
| [x] | **agentry-labs, skill-architect step 4:** `references/demo-data.md` (choosing local storage, own backend or fakes; the `DEMO=true` switch; relative dates; own app ID; what gets wiped; a check that no real data is used) and one short file per stack, `references/stack-flutter.md` and `references/stack-gpui.md`, with the lessons from Phases 3 to 6. Later phases add one file each. | claude-agent/sonnet |
| [x] | **agentry-labs, skill-architect step 5:** `SKILL.md` with these stops for the user: which apps matter; the demo data method, with the reason; the made-up story; screens and devices; journeys and video formats (App Store, website, README, other); each install. Then write `capture.yaml`, the demo code and the harness from the package's `harnesses/`, run `check`, capture, and look at the pictures with the user. Adding a video format to a project that is already set up is its own short path. Unsupported stacks get an honest answer and the `harness` driver. | claude-agent/sonnet |
| [x] | **agentry-labs, skill-architect steps 6 to 8:** run `validate.mjs`, test on the two sample projects, fix what was missed, and write `evals/evals.json` with the tested prompts, including ones that belong to `image-artifact-setup`. | claude-agent/sonnet |
| [x] | **agentry-labs:** the catalog chores for a new skill: one line in `bundles.tsv` (topic `misc`), `README.md`, `docs/components.md`, the table in `CLAUDE.md`, `CHANGELOG.md`, and a regenerated cover. Run `node scripts/check-bundles.mjs`. | claude-agent/haiku |

## Phase 9: Web and browser extensions

**Value:** Web apps and browser extensions are captured from the same yaml, with nothing added to the app beyond its demo mode.
**Done when:** `todo-ui` screenshots in both themes and one web clip are written while its demo services start and stop by themselves; a missing test ID fails; NewWrite's options page and a content-script comment modal are captured from its `capture.yaml` with made-up data in a temporary Chromium profile; the skill sets up a small web project and a browser extension.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** `src/lib/drivers/playwright.ts` with `playwright-core` (already in the catalog), loaded only when used: devices are viewport and scale, themes use `colorScheme`, targets map to test ID, text and label, video uses `page.screencast`. Wait for fonts and hide dev overlays; do not wait for `networkidle` (see `capture-pitfalls.md` in `image-artifact-setup`). A missing browser gives the install command and does not install it. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** browser extensions in `tools/capture/SPEC.md` and `src/lib/drivers/playwright.ts`: `playwright.extension` names the unpacked folder; launch Chromium through a persistent context with `--disable-extensions-except` and `--load-extension` and a temporary profile in `stateDir`, and resolve the extension ID from the service worker URL. `open` takes an extension page (`popup.html`, `options.html`) or a local fixture URL served from disk through `playwright.routes`, so content scripts inject without a network request. Add `demo.seed`, a project JS file run in the page or extension page before the first job, to fill `chrome.storage.local` or `localStorage` with made-up data. The `browser` kind keeps `size` and `scale`; themes use `colorScheme`; `wipesAppData` is false because the temporary profile is deleted with the run. | claude-agent/sonnet |
| [x] | **netwrite:** add `capture.yaml`, a `demo.seed` script (made-up provider settings, sign-off name and voice samples) and a local LinkedIn-shaped fixture page for `playwright.routes`, so the options page and a comment modal injected by the real content scripts are captured in both themes and one clip. Compare with `scripts/image-gen-tools/generate-store-assets.ts` and replace it only if the user prefers the new pictures. Ask the user before starting: this is a new change in another repo. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `apps/todo-ui/capture.yaml` and its demo data by the own-backend method: a made-up user and todos through the real API, on a separate database so development data is never touched. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-web.md` (web apps and browser extensions), web and extension signs in `detect-surfaces.mjs`, one eval, validate again. | claude-agent/haiku |

## Phase 10: Terminal apps

**Value:** Terminal apps get crisp pictures and clips from the same yaml.
**Done when:** `agentry tui` is captured on the made-up home from `demo-home.sh`, with two screens and one GIF; text that never appears fails the run.

| Done | Task | Model |
|---|---|---|
| [x] | **This Mac:** ask the user before installing VHS (`brew install vhs`, which needs `ttyd` and ffmpeg). If they say no, stop this phase here. | claude-agent/haiku |
| [x] | **gentlemans-stack:** `src/lib/drivers/vhs.ts`: turn screens and journeys into a tape file (`Env`, `Hide` and `Show` around startup, `Type`, keys, `Wait+Screen`, `Screenshot`, `Output`). Devices are columns, rows and font size; `tap` is refused by `check`. Quote typed text safely, and confirm that a `Wait` that times out makes `vhs` exit with an error. | claude-agent/sonnet |
| [x] | **agentry-labs:** a `capture.yaml` for `agentry tui`. Compare with the current README pictures; replace `capture-tui.py` only if the user prefers the new ones. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-tui.md`, detection signs, one eval, validate again. | claude-agent/haiku |

## Phase 11: Native iOS and React Native

**Value:** SwiftUI, UIKit and React Native apps are captured on the iOS simulator with no test code in the app.
**Done when:** A small SwiftUI example gives two screens in both themes and an App Store preview that passes the Phase 5 checks; a missing element fails; the docs say physical iPhones are not supported.

| Done | Task | Model |
|---|---|---|
| [x] | **This Mac:** ask the user before installing the Maestro CLI (Java 17 is here), and confirm how to turn off its usage reporting. If they say no, stop Phases 11 and 12. | claude-agent/haiku |
| [x] | **gentlemans-stack:** `src/lib/drivers/maestro.ts`: write a flow per screen and journey into a temporary folder (`launchApp` with arguments, `openLink`, `tapOn`, `inputText`, `pressKey`, `scroll`, `extendedWaitUntil`, `setDarkMode`, `takeScreenshot`), run it, and copy pictures out of Maestro's artifact folder. Never mark a step optional. Film with the simulator recorder, not Maestro's own recording. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** `tools/capture/examples/ios-swiftui`: a two-screen app made with xcodegen, with a `DEMO` build setting, its own demo app ID, fakes for one outside service and a `capture.yaml`. No native iOS app was found in `~/ws`; use a real one instead if the user names it. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-ios.md` with a React Native section (same driver, `testID` as the ID, `DEMO` through the build environment), detection signs, evals, validate again. Mark React Native "not tested on a real app" until it has been. | claude-agent/sonnet |

## Phase 12: Native Android

**Value:** Android apps, phone or TV, are captured on an emulator (phone image or the TV image); Flutter apps get Android captures too.
**Done when:** OpenCouch on the `nearpane_tv` emulator gives two screens and one clip from its `capture.yaml`; a real phone is refused before capture, because physical devices are out of scope; `todo-mobile` gives Android screenshots.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** `src/lib/devices/android.ts` and `src/lib/video/scrcpy-recorder.ts`: port the general parts of MQTIZER's `record-android.ts` (find one device, `scrcpy` to MKV, stop it, rewrite the wrong colour tag before ffmpeg). Do not use the phone's `screenrecord`, which crashes on some OnePlus phones. Leave the notification and broker steps out. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** Android in the Maestro driver, with the TV remote keys for `press`, and in the Flutter driver, with screenshots taken through adb on each `shot` event. | claude-agent/sonnet |
| [x] | **OpenCouch:** a `demo` build type with its own app ID suffix and `BuildConfig.DEMO`, fakes for Home Assistant, Immich and the service checks, and a `capture.yaml`. Ask the user before starting: this is a new change in another repo. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-android.md` (phone and TV apps), detection signs, one eval, validate again. | claude-agent/haiku |

## Phase 13: Native macOS

**Value:** SwiftUI and AppKit Mac apps are captured by drawing their real views with fakes, through the same yaml.
**Done when:** saidclean's settings and menu pictures come from its `capture.yaml` and match the current ones; one journey gives a 1920x1080 clip; an unknown view name fails.

| Done | Task | Model |
|---|---|---|
| [x] | **saidclean:** turn `Tests/DictationCoreTests/ReadmeScreenshots.swift` into a harness for the `harness` driver: read `CAPTURE_PLAN_FILE`, map `open` to named views, print events, keep the fakes and the made-up history. Make its fixed 2026 dates relative to today. Update `scripts/make-readme-images.sh`. | claude-agent/sonnet |
| [x] | **gentlemans-stack:** Mac journeys for the `harness` driver with `mac-recorder.ts`, and the general part of the Swift harness in `harnesses/`. In-app drawing covers `open`, `wait` and `do`; if a journey needs real clicks, try a short XCUITest and log whether it is worth supporting. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-macos.md`, detection signs, one eval, validate again. | claude-agent/haiku |

## Phase 14: VS Code extensions and Electron apps

**Value:** VS Code extensions and standalone Electron apps are captured from the same yaml: the real workbench or app window with made-up data and keyboard-driven UI.
**Done when:** commitGPT on a temporary git workspace with a fake provider server gives the SCM commit box with a generated message, the Hint input and the model picker in both themes, plus one clip; a small Electron example gives two screens and a 1920x1080 clip; a missing command or target fails; the skill sets up both.

| Done | Task | Model |
|---|---|---|
| [x] | **gentlemans-stack:** extend `tools/capture/SPEC.md` with the `vscode` and `electron` drivers: blocks for extension folder and workspace fixture, Electron app entry and args, device kind (`browser` for Electron; the VS Code window kind decided by the spike below), targets, themes, video source, demo env and state, timeouts and error texts. Both use `playwright-core`, loaded only when the driver is selected. | claude-agent/sonnet |
| [x] | **This Mac:** ask the user before installing `electron` for the example, and confirm VS Code (`code` is installed at `/usr/local/bin/code`, version 1.151.1) is the workbench to drive. If either is refused, stop the matching half and log it. | claude-agent/haiku |
| [x] | **gentlemans-stack:** spike VS Code first: try launching the installed `code` with `--extensionDevelopmentPath`, temporary user-data and extensions folders, `--disable-workspace-trust` and a remote debugging port, then attach Playwright over CDP to the workbench for targets, keys, themes (`workbench.colorTheme`) and pictures. If its DOM or debugging does not hold, fall back to a `@vscode/test-electron` extension test harness that runs commands and the host window grab; log the verdict and numbers as in Phase 0, then finish `src/lib/drivers/vscode.ts`. | claude-agent/sonnet |
| [ ] | **gentlemans-stack:** `src/lib/drivers/electron.ts`: launch the app with Playwright's `_electron`, take `firstWindow`, map targets to the page DOM, switch themes with `colorScheme`, capture `page.screenshot()` and record with `recordVideo` or `page.screencast`, and pass `DEMO=true` and `CAPTURE_STATE_DIR` in the environment. Kill the app and its helpers in the process-group cleanup. | claude-agent/sonnet |
| [ ] | **gentlemans-stack:** `tools/capture/examples/electron`: a small two-screen Electron app with a `DEMO` build, made-up local data in `CAPTURE_STATE_DIR`, both themes and a `capture.yaml`; add its tests to the outside smoke if Electron is installed. | claude-agent/sonnet |
| [x] | **commit-gpt:** a temporary git repo fixture with staged files, a local fake OpenAI-compatible service in `demo.services`, and `capture.yaml` screens for the SCM Generate button, the generated commit message, the Hint input and the model picker, in both themes, plus one clip. Do not change the extension's real provider path; fake it through settings (`commit-gpt.openai.baseUrl`) and the service. Ask the user before starting: this is a new change in another repo. | claude-agent/sonnet |
| [x] | **agentry-labs, with skill-architect in Improve mode:** `references/stack-vscode.md` and `references/stack-electron.md`, VS Code and Electron signs in `detect-surfaces.mjs`, one eval each, validate again. | claude-agent/haiku |

## Out of scope

- Moving the 11 projects that hold copies of the old `capture.ts`, MQTIZER included. They keep working; each can use the skill later.
- Store cards, device frames, social images and captions: `brand-assets` and `image-artifact-setup` do those.
- Uploading to App Store Connect, Google Play or YouTube.
- Running captures in CI, comparing pictures for test failures, and cloud device farms.
- Physical iPhones, Flutter desktop on Windows or Linux, watchOS, and capturing other people's apps.
- Voice-over, music, subtitles and zoom effects in videos.
- Updating the older `flutter-store-assets` skill, which still describes `tools/image-gen-tools`. Offer it separately after Phase 8.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-26 | One shared TypeScript tool, `@gentlemans-stack/capture`, separate from `brand-assets`, which calls it. Projects without JavaScript run it with `npx` at a pinned version. |
| 2026-12-26 | 1.4 is merged to `main` and not released. Capture work goes on `feat/capture-tool`; the other repos stay on their current branches. |
| 2026-12-26 | The skill is written only through skill-architect and lives in agentry-labs. `image-artifact-setup` stays separate. |
| 2026-12-26 | Demo data method follows where the app gets its data, and the user confirms it: seed local storage, run the own backend and seed it through the API, or swap in fakes. |
| 2026-12-26 | Video formats are chosen per project, so a journey has a list of outputs and the tool only ships presets. |
| 2026-12-26 | A missing element fails the run. MQTIZER's preview test skips it silently, which is the behaviour being replaced. |
| 2026-12-26 | Output keeps the existing layout, light at the device folder and dark in `dark/`, because three `brand-assets` commands and the published 1.3.0 read it. |
| 2026-12-26 | One general `harness` driver serves GPUI, native macOS and unusual stacks, so only four other drivers are needed. |
| 2026-12-26 | GPUI video is untested. Phase 0 tests it; the fallback is offscreen screenshots plus filming the real window. |
| 2026-12-26 | Flutter and GPUI come first to prove the format; it freezes after Phase 4. |
| 2026-12-26 | Names confirmed: package bin `stack-capture`, skill name `app-capture-setup`. Assumed, to confirm: skill topic `misc`. |
| 2026-12-26 | Assumed, to confirm: OpenCouch is the Android test app (only a TV emulator exists here), saidclean the macOS one, and iOS uses a small example app because no native iOS app was found in `~/ws`. |
| 2026-12-27 | GPUI video uses frames. `HeadlessAppContext::with_platform` (Apple text system, `gpui_kit::assets::Assets`, `gpui_platform::current_headless_renderer`) saved one 920x1040 PNG at scale 2 in 0.23 s matching a real window grab (fonts, icons, colours; dark theme). 300 frames at 1/30 s of a scroll, hover and animation rendered in 44.7 s (~6.7 fps) using `advance_clock`; ffmpeg made a 10.000 s, 300-frame, 920x1040 H.264 MP4 with no blank frames. |
| 2026-12-27 | `tools/capture/SPEC.md` is written (draft, format and protocol version 1; frozen in Phase 4). Choices made there: one plan per device covering both themes; physical devices always refused (`--allow-physical` reserved, errors); a journey's first `open` runs before filming; every screen and journey works alone; one missing or ambiguous device stops the run before it starts; `duo` and `duo-closed` run separately; Mac captures that wipe data refuse an app ID with data a capture did not create; defaults are startup 10 min (1 min web/terminal), step and shot 10 s, plan 30 min; blank means 99.9% one colour, duplicate means 0.1% differing pixels; crop may lose at most 5%; exit code 2 for bad yaml or usage, 1 for a failed run. |
| 2026-12-27 | Browser extensions ride the `playwright` driver in Phase 9 (unpacked extension in Chromium, local route fixtures and a `demo.seed` hook). VS Code extensions and Electron apps get their own drivers and a separate Phase 14; Phase 0's one-plan-per-device and safety rules apply to both. |
| 2026-12-28 | `brand-assets` is used outside the stack together with `capture`, so Phase 7 removes its `apps/<name>` and iPhone-set limits before the first publish. |
| 2026-12-28 | Phase 2 closed with these not tried for real: an app with only the old `capture` block (unit tests only), the Mac window grab, a newly generated app on a simulator, and a full `init-project` mobile rename. |
| 2026-12-28 | SquadCred demo story: "Morning Crew", Ava Fischer and Ben Okafor, Push, Pull and Leg Day. The API takes a client time only up to 7 days old, so the seed creates sessions through the API and then moves their dates back in the throwaway demo database. |
| 2026-12-28 | SquadCred's demo build gets its own ID through `$(APP_ID_SUFFIX)` on the app target only, set by `FLUTTER_XCODE_APP_ID_SUFFIX` in `demo.env`. Overriding `PRODUCT_BUNDLE_IDENTIFIER` would also rename every embedded framework. |
| 2026-12-28 | The Mac data rule in `SPEC.md` section 6 was not implemented in Phase 2. It is now (`devices/mac-app-data.ts`), found before any macOS demo run. |
| 2026-12-28 | Seen on SquadCred: one of four iPhone runs gave the same picture for every screen (the checks failed it), cause unknown. When the harness fails to build, the tool shows only `ended without "done"`, not the build error. |
| 2026-12-28 | Phase 3 passed: 12 screenshots, iPhone and macOS. The demo ID is `com.sanyamarya.squadcred.demo` (the user's rule: IDs start with `com.sanyamarya`), set by `FLUTTER_XCODE_APP_BUNDLE_ID` over `$(APP_BUNDLE_ID:default=app.squadcred)`; this replaces the `APP_ID_SUFFIX` row above. |
| 2026-12-28 | Mac captures now leave full screen, retry a refused resize or grab, hold 6 s and keep the app in front. A hidden window stalled the harness (1 of 3 runs without, 0 of 3 with). |
| 2026-12-28 | After each Flutter device the tool rewrites the Xcode settings without the demo defines, keeps the pictures of a failed run in `<output>/rejected/`, and prints the last output of a harness or service that exits early. SquadCred's demo marks the monthly weigh-in card as answered. |
| 2026-12-28 | Open, not fixed: intermittent iPhone failures (same picture for every screen, twice; Flutter exiting with code 1 after `done`, once). The next four runs passed. The kept pictures and printed output are there to find the cause when it happens again. |
| 2026-12-28 | nearsocket draws each screen in a new offscreen window and holds port 15151 during the run, so the window always shows the gateway as running. `scroll` without `in` turns the wheel at the window's centre, which is its only scrolling area. |
| 2026-12-28 | Version 1 is frozen with journeys not yet run by any GPUI harness (Phase 6) and `do` not used by either project. Gaps found later can only add to the format. |
| 2026-12-28 | The Mac recorder uses `screencapture -v -R<rect>`: it finishes its file on SIGINT. It does not say when it began, so the clip's start is worked out from the file's length. It always draws the pointer, so the recorder moves the pointer out of the window first. Tried on SquadCred's Mac window. |
| 2026-12-28 | While filming, the Flutter harness sends taps to the hit-tested widgets itself and scrolls with the list's own animation, because the test binding paints a crosshair into the video for every pointer it handles. `scroll` in a journey therefore moves exactly `by`, and `dispatchEvent` cannot be used: on a device it drops events that did not come from the tester. |
| 2026-12-28 | GPUI journeys are filmed as frames. The frame count is only compared with the plan when a journey has no `waitFor`, which ends as soon as its target shows. In a journey the nearsocket harness scrolls with `by` only. |
| 2026-12-28 | A harness must move the pointer to a scroll area before comparing pictures: the hover highlight it causes otherwise passes as movement. |
| 2026-12-28 | Phase 8: the skill was tested by two fresh agents on copies of `router_radar` and `hello-gpui`; both ended in a passing capture and added a screen with a yaml edit only. Found: the Rust harness never switches the theme, so dark pictures of a GPUI app come out light without an error. Fixed the same day: `has_dark` became `set_dark`, which switches the theme (harness, nearsocket's copy, skill). `flutter-store-assets` is deprecated, and `image-gen-tools` with it. |
| 2026-12-28 | Phase 9: `playwright.routes` is a map in `capture.yaml` (URL to file) and `demo.seed` runs before every job, not only the first, because each job has a new browser. Video is recorded at full resolution by forcing the browser's device scale factor; asking the recorder for a larger size only pads it. |
| 2026-12-28 | Phase 9: with a real backend, data carries over from one job to the next: the dark picture of `todo-ui` showed the light journey's changes. The demo resets the todos before every job; the tool does not. `todo-ui` also needed an `aria-label` on its todo field, and signs up once because sign-in allows 5 tries a minute. |
| 2026-12-28 | Phase 9: an extension's service worker requests are not intercepted, so `routes` blocking covers pages only. netwrite's pictures are new and `generate-store-assets.ts` is kept until the user chooses. netwrite's options page shows "No providers yet" under a saved provider (its CSS overrides `hidden`); not fixed here. |
| 2026-12-28 | Phase 9: two fresh agents set up a small web app and a netwrite copy with the skill; both passed. Found: a journey video could end before its last change (the driver now films 500 ms longer), and `dist/<app>` can fall inside a built extension (now refused). The skill gaps they found are fixed; the skill was not tested again after that. |
| 2026-12-28 | Phase 10: VHS 2.0.1 needs no `ttyd` and has `Set Columns` and `Set Rows`, so the planned measuring tape is not needed. Text is drawn at twice `fontSize`. The `waitFor` steps right after a journey's `open` are not filmed. `home`, `end`, F-keys and several modified keys are refused by `check`, because VHS cannot press them. The driver removes `NO_COLOR` and `FORCE_COLOR`: a shell with both set gave one-colour pictures that passed every check. |
| 2026-12-28 | Phase 10: the first `agentry tui` run showed the real repository instead of the made-up project: the launcher hid a failed demo setup in a pipe. The launcher now stops on failure. The setup itself failed because git tidied a new repository while agentry cloned it; the launcher turns that off. The README pictures and `capture-tui.py` are unchanged until the user chooses. |
| 2026-12-28 | Phase 11: Maestro 2.14.0 from `mobile-dev-inc/tap`, with usage reporting off. iOS does not report which field has focus, so `type` without `into` checks that the text appears. The tool pins the simulator's status bar to 9:41, so that identical screens give identical pictures. One flow takes 15 to 40 s. |
| 2026-12-28 | Phase 11: `check` had the iOS key list inverted (`enter` and `backspace` refused). Also fixed: a run without journeys crashed when the last output had videos. |
| 2026-12-28 | For Phase 12: the flow presses Backspace for every key except `enter`; map the Android keys before making `android-emulator` available. |
| 2026-12-28 | Phase 12: scrcpy 5.1 ends cleanly on SIGINT, but prints "Recording started" only at exit when piped; the video is taken to start 200 ms after its `Device:` line (measured on an emulator). `screenrecord` is not used. |
| 2026-12-28 | Phase 12: the only installed system image is a phone image, so the `nearpane_tv` emulator shows a phone status bar. A `stack_phone` AVD was created for Flutter. `todo-mobile` was checked with a temporary `android` device; its committed spec stays iPhone only, so a normal run needs no emulator. |
| 2026-12-28 | Phase 13: a native Mac harness draws its own video frames instead of the host filming the window (user's choice). `CGWindowListCreateImage` on the harness's own window needs no Screen Recording permission and kept up at 30 fps (90 of 90 frames distinct). `mac-recorder.ts` is not used; SPEC 5.2 was updated. No XCUITest: `open`, `wait` and `do` covered saidclean. |
| 2026-12-28 | Phase 14: the user declined installing `electron`, so the Electron driver, example and skill reference are not built; `vscode` alone is done. |
| 2026-12-28 | Phase 14 spike: Playwright's `_electron.launch` drives VS Code 1.151.1 directly (workbench in 4 s, pictures, keys and `page.screencast` work), so no CDP attach and no `@vscode/test-electron`. The profile needs a short path: VS Code exits when its socket path passes 103 characters. |
| 2026-12-28 | Phase 14: a `vscode` window is a `browser` device (no new kind), and `open` is a command palette title. The native title bar hides "Extension Development Host". |
| 2026-12-28 | Added after Phase 14: a `popup` step draws the extension popup or side panel in a frame over the web page (a copy of the extension lists the page as `web_accessible_resources`). Tried only on a made-up test extension; none of the projects has a popup. |
