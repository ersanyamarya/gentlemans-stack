# Capture specification

Format version **1**, protocol version **1**. Status: **frozen, version 1**. Keys, steps, fields
and error codes may be added but never changed or removed.

This is the contract between `capture.yaml`, the tool (`@gentlemans-stack/capture`, bin `stack-capture`), the harness in each
project and the setup skill. "Must" is a requirement. Text in `code` after "Error:" is exact; `<x>` is filled in. Limits marked
*chosen* are design values, not measurements.

## 1. Terms and files

| Term | Meaning |
|---|---|
| Project root | `--root`, else `CAPTURE_ROOT`, else the nearest folder at or above the working directory with `gentlemans-stack.config.json` or `.git` (a file or a folder), else the working directory. |
| App folder | The folder that holds `capture.yaml`. |
| Job | One screenshot (screen, device, theme) or one recording (journey, device, theme). |
| Harness | Test code in the project that runs the jobs and reports over the protocol (section 6). |
| Host | The tool's own process on this Mac. |
| Logical pixel | Points on Apple systems, dp on Android, CSS pixels on the web. |

`capture.yaml` is looked for in the working directory, then `<root>/`, `<root>/apps/*/` and `<root>/packages/*/`. `--app=<name>`
picks the file whose `app` is that name.

| Case | Error |
|---|---|
| None found | `No capture.yaml found in <root>, apps/* or packages/*.` |
| Several, no `--app` | `Several apps have a capture.yaml (<names>). Pass --app=<name>.` |
| `--app` matches none | `No capture.yaml has app "<name>". Found: <names>.` |

## 2. Command line

| Command | Does |
|---|---|
| `stack-capture run` (default) | Validates, checks devices, captures, checks the result, replaces the old output. |
| `stack-capture check` | Validates the yaml and reports features this tool version does not have yet. Starts nothing. |
| `stack-capture list` | Prints apps, devices, themes, screens, journeys and outputs. Starts nothing. |

| Flag | Meaning |
|---|---|
| `--app=<name>`, `--root=<path>` | See section 1. |
| `--device=<name>`, `--theme=<light\|dark>`, `--only=<screen or journey>` | Filters. Each may be repeated. A name that matches both a screen and a journey selects both. |
| `--allow-physical` | Reserved. Version 1 supports no physical device. Error: `--allow-physical is not supported: capture runs on simulators, emulators and this Mac only.` |
| `--help`, `-h` | Prints the usage. |

| Exit code | When |
|---|---|
| 0 | Everything asked for was captured and passed every check. |
| 1 | A device, permission, port, service, harness, recording or check failed. |
| 2 | Wrong usage or an invalid `capture.yaml`. Nothing was started. |
| 130, 143 | Stopped by SIGINT or SIGTERM, after the cleanup in section 6.6. |

Run errors print to stderr as `stack-capture <command>: <message>`. Unknown filter: `Unknown <device|theme|screen or journey> "<name>". Use <names>.`
A filter that leaves no job: `Nothing to capture: no screen or journey matches these filters.` Both exit 2.

## 3. capture.yaml

YAML 1.2. Unknown and repeated keys are errors. All problems are listed at once:

```text
Invalid <file>:
  - <path>: <message>
```

Paths look like `journeys[0].steps[2].tap`; a problem with the whole file uses `(root)`.

### 3.1 General error texts

Tables below name these by code and list only the additional texts.

| Code | Text |
|---|---|
| E-syntax | `not valid YAML at line <n>, column <n>: <parser message>` |
| E-required | `is required` |
| E-type | `must be <a string\|a whole number\|a number\|true or false\|a list\|a map>, got <type>`, plus `; put it in quotes` when a string was wanted and a number or boolean was given |
| E-enum | `must be one of <values>; got "<value>"` |
| E-key | `unknown key "<key>"; use <allowed keys>` |
| E-empty | `must not be empty` |
| E-range | `must be between <min> and <max>, got <n>` |
| E-name | `"<value>" is not a valid name: use letters, digits, dashes and underscores` (`^[A-Za-z0-9_-]+$`) |
| E-unique | `"<value>" is used twice` (compared without case, because macOS file names ignore it) |
| E-unknown | `"<value>" is not in <devices\|themes\|profiles\|screens>; use <names>` |
| E-inside | `"<value>" must be a folder inside the project root` |

### 3.2 Top level

| Key | Type | Default | Rules and additional errors |
|---|---|---|---|
| `version` | `1` | required | `version <n> is not supported; this tool reads version 1` |
| `app` | name | required | E-name. Used for the default output path. |
| `driver` | `flutter`, `harness`, `playwright`, `vhs`, `maestro`, `vscode` | required | E-enum |
| `output` | path from the project root | `dist/<app>` | E-inside. See 8.3 for refused folders. |
| `harness` | map (3.3) | required for `harness` | Only for that driver: `only for driver "harness"` |
| `playwright` | map (3.3) | required for `playwright` | `only for driver "playwright"` |
| `maestro` | map (3.3) | required for `maestro` | `only for driver "maestro"` |
| `vscode` | map (3.3) | required for `vscode` | `only for driver "vscode"` |
| `timeouts` | map (3.4) | see 3.4 | For every driver |
| `demo` | map (3.5) | required | `is required: say where the made-up data comes from (storage, backend or fakes)` |
| `devices` | map of name to device (3.6) | required, 1 or more | E-name on the name |
| `themes` | list of `light`, `dark` | `[light, dark]` | At least 1, E-unique. Order is always light, then dark. |
| `screens` | list (3.7) | `[]` | |
| `journeys` | list (3.8) | `[]` | Both lists empty: `(root): name at least one screen or journey` |
| `profiles` | map of name to profile (3.9) | `{}` | E-name. A preset's name: `"<name>" is a built-in profile; choose another name` |

### 3.3 Driver blocks

Flutter needs no block: its files are fixed (section 5.1). VHS needs none: `open` is the command to run.

| Key | Type | Default | Meaning and errors |
|---|---|---|---|
| `harness.command` | string | required | Without `args` it runs as `/bin/sh -c <command>`. With `args` it is one executable, started without a shell. |
| `harness.args` | list of strings | none | |
| `harness.cwd` | path from the project root | project root | E-inside |
| `harness.steps` | list of step words | all | What this harness can do. `open` is always included. |
| `harness.targets` | list of `id`, `text`, `label` | `[id]` | What this harness can find. |
| `playwright.baseUrl` | URL | required without `extension` | Must be local (8.2). `open` is resolved against it. |
| `playwright.extension` | path from the project root | none | An unpacked, built browser extension with a background service worker. E-inside. |
| `playwright.routes` | map of URL to path | `{}` | Each http or https URL is served from its file instead of the network, so it may name any host. Error: `must be an http or https URL`. E-inside on the file. |
| `maestro.build` | string | none | Run with `/bin/sh -c` in the project root, once, before the devices. |
| `maestro.appFile` | path from the project root | required | The `.app` or `.apk` to install. Missing after the build: `maestro.appFile not found: <path>` (exit 1). |
| `vscode.extension` | path from the project root | required | The built extension's folder; may be the project root. E-inside. |
| `vscode.workspace` | path from the project root | none | A folder copied for every job; the copy keeps its name. E-inside, not the project root. Without it the workspace is empty. |
| `vscode.setup` | string | none | Run with `/bin/sh -c` in the workspace copy before every job, with `demo.env`, for example to make a git repository. |
| `vscode.settings` | map | `{}` | VS Code settings for the temporary profile. They win over the tool's, except the color theme. A secret's name: `"<name>" looks like a secret; keep secrets out of capture.yaml`. A URL must be local: `"<host>" is not a local address`. |
| `vscode.executable` | string | the installed VS Code | The program to start, not the `code` shell command. |

### 3.4 Timeouts

Whole milliseconds, 1000 to 7200000 (E-range).

| Key | Default | Limits |
|---|---|---|
| `timeouts.startup` | 600000 (`flutter`, `harness`, `maestro`, `vscode`), 60000 (`playwright`, `vhs`) | Process start, build included, to the start of the first job |
| `timeouts.ready` | 30000 | Inside a harness: from starting the app to `isReady` |
| `timeouts.step` | 10000 | Each `open`, `tap`, `type`, `press`, `scroll`, `do`, and the default for `waitFor` |
| `timeouts.shot` | 10000 | Taking and saving one screenshot |
| `timeouts.overall` | 1800000 | One plan: one device, all its themes, screens and journeys |

### 3.5 Demo

| Key | Type | Default | Rules and additional errors |
|---|---|---|---|
| `demo.method` | `storage`, `backend`, `fakes` | required | `storage`: the app's local storage is seeded. `backend`: the project's own backend runs locally and is seeded through its API. `fakes`: outside sources are replaced in code; also the value for an app with no outside data. |
| `demo.appId` | string | none | Bundle ID or application ID of the demo build. Required for `maestro`: `is required for driver "maestro"`. |
| `demo.defines` | map of string to string | `{}` | Flutter only: `only for driver "flutter"; use demo.env`. The tool always adds `DEMO=true`. Other value: `DEMO must be "true"`. |
| `demo.env` | map of string to string or `null` | `{}` | Environment of the services, the build and the harness. `null` removes an inherited variable. |
| `demo.seed` | path from the project root | none | Playwright only: `only for driver "playwright"`. A JavaScript file run in the page before every screen and journey (5.2). E-inside. |
| `demo.services` | list | `[]` | Started in order, stopped in reverse. Required for `backend`: `method "backend" needs at least one service` |
| `demo.services[].command`, `args`, `cwd` | as in `harness` | `command` required | |
| `demo.services[].env` | as `demo.env` | `{}` | Added on top of `demo.env` |
| `demo.services[].ready` | map with exactly one of `log`, `url` | required | `log`: plain text found in one line of stdout or stderr. `url`: local URL that answers with status 200 to 399. Error: `use exactly one of log and url` |
| `demo.services[].ports` | list of 1 to 65535 | `[]` | Extra ports that must be free before the start |
| `demo.services[].timeoutMs` | 1000 to 7200000 | 180000 | Time to become ready |
| `demo.wipesAppData` | boolean | required | `is required: true when the demo build clears the app's saved data`. `true` only for `flutter` and `maestro`: `only an app in its own sandbox may be wiped; driver "<driver>" must use a folder of its own` |

Names starting with `CAPTURE_` in `defines` or `env`: `"<name>" is set by the tool`. A name containing `SECRET`, `PASSWORD`,
`PASSWD`, `TOKEN`, `PRIVATE_KEY`, `API_KEY` or `CREDENTIAL`: `"<name>" looks like a secret; keep secrets out of capture.yaml`.
URL rules are in 8.2.

### 3.6 Devices

| Key | Type | Default | Applies to |
|---|---|---|---|
| `kind` | `ios-simulator`, `android-emulator`, `mac-window`, `offscreen`, `browser`, `terminal` | required | all |
| `size` | two whole numbers, 1 to 10000 | see below | `mac-window`, `offscreen`, `browser`: logical width, height. `terminal`: columns, rows. |
| `scale` | 1, 2 or 3 | 2 | `mac-window`, `offscreen`, `browser` |
| `simulator` | `iphone`, `ipad`, `duo`, or an exact simulator name | by device name: `iphone`; `ipad`; `duo` and `duo-closed` give `duo` | `ios-simulator`. Any other device name: `is required: name a simulator, or use iphone, ipad or duo` |
| `posture` | `open`, `closed` | `closed` for `duo-closed`, else `open` | `ios-simulator` of family `duo` |
| `emulator` | AVD name | the only running emulator | `android-emulator` |
| `fontSize` | 8 to 64 | 16 | `terminal` |

`size` is required for `offscreen`, `browser` and `terminal`. For `mac-window` it defaults to `[1440, 900]` with `flutter`; with
`harness` it is optional, and without it each window keeps its own size. A key on the wrong kind: `only for <kinds>`. A kind the
driver cannot use: `driver "<driver>" cannot use kind "<kind>"; use <kinds>`.

Names that `brand-assets` reads have a fixed meaning. Error: `"<name>" must be <requirement>, because brand-assets reads it`.

| Name | Requirement |
|---|---|
| `iphone`, `ipad` | an iPhone / iPad simulator |
| `duo`, `duo-closed` | an iPhone Duo simulator, open / closed |
| `macos` | a Mac window |

### 3.7 Screens

| Key | Type | Default | Meaning |
|---|---|---|---|
| `name` | name | required, unique | File name, without `.png` |
| `open` | string | required | See `open` in section 4 |
| `steps` | list of steps | `[]` | Run after `open` has settled |
| `waitMs` | 0 to 60000 | 2000 | Wait after the last step, before the picture |
| `devices` | list of device names | all | E-unknown, E-empty |
| `themes` | list of themes | all in `themes` | E-unknown, E-empty |
| `sameAs` | list of screen names | `[]` | Screens allowed to have the same picture as this one |
| `sameInThemes` | boolean | `false` | Light and dark may be the same picture |

A screenshot job is: `open`, wait 1000 ms, `steps`, wait `waitMs`, take the picture. Each job must work alone and in any order.
Steps in `screens` cannot contain `open` for `vhs` (`driver "vhs" can open only once`).

### 3.8 Journeys

| Key | Type | Default | Meaning |
|---|---|---|---|
| `name` | name | required, unique | Folder name |
| `steps` | list of steps | required | First step must be `open`: `the first step must be open`. Something must follow it: `add a step after open`. |
| `outputs` | list | required, 1 or more | One file each |
| `outputs[].profile` | preset or project profile | required | E-unknown |
| `outputs[].device` | device name | required | E-unknown |
| `outputs[].theme` | theme | required | E-unknown |

Two outputs of one journey with the same profile would write the same file: `profile "<name>" is used twice in this journey; add a profile that extends it`.

The first `open` runs before filming and settles for 1000 ms. **The video starts right after that**, on the second step, and ends
when the last step ends. A journey is filmed once per device and theme, then encoded once per output.

### 3.9 Profiles

| Key | Type | Rules |
|---|---|---|
| `extends` | preset or project profile | Required. E-unknown. Loop: `extends itself through <a> -> <b> -> <a>` |
| `format` | `mp4`, `gif` | Sets the extension |
| `width`, `height` | even, 2 to 7680 | `must be even, got <n>`. With one of them the other keeps the aspect, rounded to even. |
| `fit` | `cover`, `contain` | Used when both are set. `cover` crops the centre, `contain` adds black bars. |
| `fps` | 1 to 60 | |
| `minSeconds`, `maxSeconds` | 0 to 600 | `minSeconds must not be more than maxSeconds` |
| `quality` | 0 to 51 | x264 CRF. Not for `gif`: `only for format mp4` |
| `audio` | `none`, `silent` | `silent` adds a silent stereo track. Not for `gif`. |
| `poster` | boolean | Also writes `<profile>.jpg` from the first frame |
| `maxMegabytes` | 1 to 10000 | 1 MB is 1,000,000 bytes |

| Preset | format | width x height | fit | fps | seconds | quality | audio | poster | max MB |
|---|---|---|---|---|---|---|---|---|---|
| `app-store-iphone` | mp4 | 886x1920 | cover | 30 | 15 to 30 | 18 | silent | no | 500 |
| `app-store-mac` | mp4 | 1920x1080 | cover | 30 | 15 to 30 | 18 | silent | no | 500 |
| `web-clip` | mp4 | 720 wide | - | 30 | 0 to 60 | 23 | none | yes | 50 |
| `gif` | gif | 480 wide | - | 10 | 0 to 15 | - | none | no | 20 |

Rules when encoding:

- A profile whose `extends` chain reaches an `app-store-` preset is a store profile. It may change size only to 886x1920 or
  1920x886 (iPhone) or 1920x1080 (Mac), and may lower `fps`, `maxSeconds` and `maxMegabytes` or raise `minSeconds`. Anything else:
  `<key> <value> breaks the App Store preview rules: <rule>`.
- A store profile longer than `maxSeconds` **fails**. Any other profile is cut there and the tool prints
  `<journey>/<profile>: cut from <a> s to <b> s`. Shorter than `minSeconds` always fails.
- `cover` may crop at most 5 % of the width or height (*chosen*). More fails, with the text in 7.3.
- Nothing is enlarged. When only a width or height is set, a smaller source keeps its size. When both are set, a smaller source fails.
- MP4: H.264 High, level 4.0 for store profiles, `yuv420p`, `+faststart`, constant frame rate. `silent` is AAC, stereo, 48 kHz,
  256 kbit/s. GIF: `palettegen` and `paletteuse`, endless loop.

## 4. Steps and targets

A step is a map with exactly one step word. Errors: `use exactly one step word per step` and
`unknown step "<word>"; use open, tap, type, press, scroll, wait, waitFor, do, popup`.

| Step | Value | Behaviour |
|---|---|---|
| `open` | string, not empty | Flutter: a route starting with `/` (`must start with "/"`). Harness: a page name the harness knows. Playwright: a path starting with `/`, or a URL listed in `playwright.routes` (`must start with "/", or be a URL listed in playwright.routes`); with `playwright.extension`, a path or name is a page of the extension, such as `options.html`. VHS: the shell command to run. Maestro: `/` starts the app fresh, anything with a scheme is opened as a link. Any sheet or dialog left open must be gone afterwards. VS Code: `/` is the window as it starts, anything else is the title of a command in the command palette. |
| `tap` | target | Waits for the target, then taps its centre. |
| `type` | string, or `{ text, into }` with `into` a target | With `into`: focuses that field and replaces its content. Without: types at the focused field; none focused is an error. |
| `press` | key | `escape`, or modifiers and one key joined with `-`: `cmd-3`, `ctrl-shift-p`. |
| `scroll` | `{ by, in }` or `{ to, in }` | `by`: logical pixels, -10000 to 10000, not 0; positive shows content further down. `to`: a target to bring fully into view. `in`: the scrolling area's target; default is the first vertical one on the screen. Error: `use exactly one of by and to` |
| `wait` | 1 to 60000 | Milliseconds. |
| `waitFor` | target, plus `timeoutMs` (1 to 600000, default `timeouts.step`) | Continues as soon as the target is visible. |
| `do` | name | Runs a named function in the project's harness. |
| `popup` | extension page, or `{ page, dock, size }` | Playwright with `playwright.extension` only (`needs playwright.extension`). Draws the page over the current web page. See 5.2. |

**Keys.** One printable character, `f1` to `f12`, `enter`, `escape`, `tab`, `space`, `backspace`, `delete`, `up`, `down`, `left`,
`right`, `home`, `end`, `pageup`, `pagedown`, `back`, `center`, `menu`, `play-pause`. Modifiers: `cmd`, `ctrl`, `alt`, `shift`.
The minus key is `minus`. Error: `unknown key "<key>"`.

**Timing.** Screens: steps are instant and only waits take time. Journeys: `scroll` takes 500 ms and `type` 60 ms per character;
`open`, `tap`, `press` and `do` add nothing of their own. Time is the real clock when the host films, so waits must follow a
stopwatch and never a frame count (debug builds draw slower than 30 fps). In frame capture time is virtual and moves 1/30 s per
frame. Harnesses must not wait for the app to go idle: a live stream or an animation never does.

**Targets** have exactly one of `id`, `text`, `label` (`use exactly one of id, text and label`) and an optional `nth`, counted
from 0.

| Rule | |
|---|---|
| Matching | The whole string, case-sensitive, with outer spaces removed. Never a pattern. |
| Which elements count | Only visible ones that can receive a tap. For `waitFor`, visible is enough. |
| Search | Repeated until it matches or the step's time runs out. |
| Several matches | An error without `nth`. Never the first one silently. |
| Nothing found | An error. **No step is ever skipped or optional.** |

| Failure | Message part (the tool puts it in the frame of section 6.5) |
|---|---|
| Not found | `no element with <id\|text\|label> "<value>" within <n> ms` |
| Several | `<count> elements have <id\|text\|label> "<value>"; add nth` |
| `nth` too high | `only <count> elements have <id\|text\|label> "<value>", so nth <n> does not exist` |
| Unknown page | `cannot open "<value>"` |
| Unknown `do` | `no function "<name>" in the harness; it has <names>` |
| No focus | `nothing is focused to type into` |
| Nothing scrolls | `nothing to scroll` |
| Did not move | `scroll did not move` |
| Too slow | `did not finish within <n> ms` |

## 5. Drivers

### 5.1 What each driver covers

| | `flutter` | `harness` | `playwright` | `vhs` | `maestro` | `vscode` |
|---|---|---|---|---|---|---|
| Stacks | Flutter on iOS, macOS, Android | Rust GPUI, native macOS, anything unusual | Web apps and sites | Terminal apps | SwiftUI, UIKit, React Native, native Android and Android TV | VS Code extensions |
| Plan phase | 2 screens, 5 video, 12 Android | 1 screens, 6 GPUI video, 13 macOS | 9 | 10 | 11 iOS, 12 Android | 14 |
| Kinds | `ios-simulator`, `mac-window`, `android-emulator` | `offscreen`, `mac-window` | `browser` | `terminal` | `ios-simulator`, `android-emulator` | `browser` |
| `open`, `press`, `wait`, `waitFor`, `type` | yes | as declared | yes | yes; `open` once | yes | yes |
| `type` with `into` | yes | as declared | yes | no | yes | yes |
| `tap`, `scroll` | yes | as declared | yes | no | yes; `scroll.in` no | yes |
| `do` | yes | as declared | no | no | no | no |
| `popup` | no | no | with an extension | no | no | no |
| `id` | `ValueKey<String>` | harness's own ID | test ID | no | accessibility ID, resource ID, `testID` | test ID |
| `text` | widget text | if declared | visible text | `waitFor` only | visible text | visible text |
| `label` | semantics label | if declared | accessible label | no | accessibility label | accessible label |
| `nth` | yes | yes | yes | no | yes | yes |
| Modifiers | all | all | all | `ctrl`, `alt`, `shift` | none | all |
| Keys not supported | `center`, `menu`, `play-pause` | none | `back`, `center`, `menu`, `play-pause` | those of `playwright`, and `home`, `end`, `f1` to `f12` | iOS: all but `enter`, `backspace`. Android: all but `enter`, `backspace`, `tab`, `back`, `up`, `down`, `left`, `right`, `center`, `menu`, `play-pause`. | `back`, `center`, `menu`, `play-pause` |
| Themes | both, in the app | both, in the app | both, `colorScheme` | both, terminal colours | both, system setting, restored afterwards | both, `Default Light Modern` and `Default Dark Modern` |
| Picture taken by | simulator: Flutter. Mac and Android: host | harness | tool | tool | Maestro | tool |
| Video source | host recorder | frames from the harness | `page.screencast` at 30 fps | VHS at 30 fps | host recorder | `page.screencast` at 30 fps |

All profiles work with every video source. Anything marked "no" fails validation, before a service, build or device starts:

| Case | Error at the yaml path |
|---|---|
| Step | `driver "<driver>" cannot do "<step>"`, and for a declared harness `this harness does not list "<step>" in harness.steps` |
| Target | `driver "<driver>" cannot find by <id\|text\|label>`, or `this harness does not list "<target>" in harness.targets` |
| `nth`, `into`, `in` | `driver "<driver>" does not support <key>` |
| Key | `driver "<driver>" cannot press "<key>" on <kind>` |
| Driver, kind or video of a later phase | `<feature> is not available in capture <version>` (from `check` and `run`; loading the file still works) |

### 5.2 Driver notes

**flutter.** One `flutter drive --driver=test_driver/integration_test.dart --target=integration_test/capture_harness_test.dart -d <device>`
per device, run in the app folder, one after another because they share `build/`.

- The plan is `--dart-define=CAPTURE_PLAN=<json>`. `CAPTURE_DIR` is set to the plan's `outDir`, so the host-side
  `test_driver/integration_test.dart` stays as it is.
- On a simulator, `takeScreenshot` keeps the bytes in the app and the driver writes them **after the test ends**. So files are
  checked after the process exits, not on `shot`.
- On the Mac and Android the host takes the picture on `shot`: `screencapture -l <window> -o -x`, or `adb exec-out screencap -p`.
- The Mac window belongs to `PRODUCT_NAME` in `macos/Runner/Configs/AppInfo.xcconfig`. It is resized once, before the first grab,
  followed by 1200 ms; later grabs wait 400 ms.
- `isReady` is polled; there is no fixed startup wait. The project's part, `capture_app.dart`, has `startApp`, `isReady`,
  `openRoute`, `setTheme` and `captureActions` (the `do` functions).

**flutter, old harness.** When `capture_harness_test.dart` is missing and `integration_test/capture_test.dart` exists, the tool sends
the 1.3.0 plan: `CAPTURE_PLAN` as `[{ action?, name, route, waitMs? }]`, `CAPTURE_DIR`, and `CAPTURE_DESKTOP=true` on the Mac. It
reads `CAPTURE_SHOT <name>` and needs exit code 0 plus all files. It prints
`This app has the old capture harness: screenshots only. See "Upgrade" in the README.` Allowed: both themes, screens with no step
or one `do`, no journeys, no `--theme` or `--only`. Otherwise: `the old capture harness cannot do this; upgrade it`.

**harness, GPUI.** Phase 0 measured this with gpui 0.3.0 and
`HeadlessAppContext::with_platform(AppleTextSystem, gpui_kit::assets::Assets, gpui_platform::current_headless_renderer)` at scale 2.
**Verdict: GPUI video uses frame capture, not window recording.**

| Measured | Result |
|---|---|
| Screenshot | 460x520 logical gave 920x1040 in 0.23 s; fonts, icons and colours matched a grab of the real window |
| 300 frames at 1/30 s | 44.7 s, about 6.7 frames a second, no blank frame |
| Encoded with libx264 | 10.000000 s, 300 frames, 30 fps, 920x1040, 141 KB |

- Time: `cx.advance_clock`. Animations read `background_executor().now()`, which follows the test scheduler.
- Theme: `Theme::change`. Scroll: `ScrollHandle::set_offset`. Hover: `window.simulate_mouse_move`, reached through `do`.
- `id: x` is `ElementId::Name("x")`; `id: x` with `nth: 2` is `ElementId::NamedInteger("x", 2)`. For this pair `nth` is part of the ID.
- Settle after each step: run until parked, then draw.

**harness, native macOS.** The harness draws its real views in its own windows and saves its own pictures, which needs no Screen
Recording permission. It declares `steps: [open, wait, do]`. A video is made of frames the harness takes of its own window, so it
needs no permission either; they are taken on the real clock, one every 1/30 s. `windowId` in `journey-start` is accepted and unused.

**playwright.** `playwright-core` is loaded only when used, with its full Chromium (not the headless shell), headless, one
browser per device. Every screen and journey gets a new context with `size` as viewport, `scale` as device scale factor and the
job's theme as `colorScheme`. The order is the one of 6.2. After `open` it waits for `load` and `document.fonts.ready`, never
for `networkidle`; a status of 400 or more fails (`cannot open "<value>": status <n>`). It hides `nextjs-portal`,
`.TanStackRouterDevtools` and `.tsqd-parent-container`. `id` is the test ID, `text` the visible text and `label` the accessible
label; a placeholder is none of them. A journey is recorded with `page.screencast` at `size` times `scale`, from after its first
`open` settled until 500 ms after the last step, so that the last change is in the video.

- **Extensions.** Each job launches Chromium with `--disable-extensions-except` and `--load-extension` and a new temporary
  profile, and reads the extension ID from the service worker's URL (`the extension has no service worker, so its ID cannot
  be found`). Page requests to another computer that are not in `routes` are blocked and printed once. Requests made by the
  service worker are **not** intercepted, so seed any API address it calls with a local one.
- **`popup`** draws an extension page in a frame over the web page, so a picture shows what the extension acts on. A plain
  popup sits top right at the size its content asks for (25 x 25 to 800 x 600), or at `size`. With `dock: side` it is a side
  panel: full height, `size[0]` or 360 wide, and the page gives up that width. A later `popup` replaces it, `open` removes it.
  While it is there, targets are looked for in the popup and in the page (`nth` counts the popup's first). The page must be
  framed, so the tool loads a copy of the extension with the page added to `web_accessible_resources`; the build is not
  changed. Errors: `popup: <page> not found in the extension`, `popup "<page>" did not load`. It is not a real browser popup:
  it has no toolbar and `window.close()` does not close it.
- **`demo.seed`** is evaluated in the page before each job's `open`: in the extension's origin when there is one (so
  `chrome.storage` works), else after opening `/` of `baseUrl`. A promise as the last expression is awaited; top-level
  `await` is not possible. Error: `demo.seed failed: <message>`.
- **State.** The browser is new for each job; a backend is not. A seed that resets the backend's data keeps a journey from
  changing later pictures.
- **Before a service starts** it checks the files: `Chromium is not installed. Run: npx playwright-core install chromium`,
  `playwright.extension: no manifest.json in <path>. Build the extension first.`, `playwright.routes: file not found: <path>`,
  `demo.seed not found: <path>`, and, for an output folder inside the extension, `output "<folder>" is inside
  playwright.extension, so the captures would ship with the extension. Set output to another folder.`

**vhs.** VHS 2 or newer (`VHS 2 or newer is needed. Run: brew install vhs`). One tape per job, run in a folder of its own.
`size` is columns and rows. Text is drawn at twice `fontSize`, so pictures are sharp.

- **`open`** is a shell command, run with `sh` in the project root on a cleared screen. A command that ends with a status other
  than 0 fails the job: `open: the command exited with status <n>`.
- **Startup** is not filmed: it is between `Hide` and `Show`. In a journey, the `waitFor` steps that directly follow the first
  `open` are part of the startup, so a slow program says with them that it is ready. Recording ends 500 ms after the last step.
- **`waitFor`** is `Wait+Screen@<n>ms /<text>/` with the text escaped. Error: `"<text>" did not appear within <n> ms`.
- **Keys.** With modifiers: a letter with `ctrl`, `alt` or `shift`; `enter` and `tab` with `alt` or `shift`; `enter`, `space`,
  `backspace`, the arrows and `minus` with `ctrl`. `alt-shift` works only together with `ctrl`.
- **Environment.** `HOME` is an empty folder of the job's own unless `demo.env.HOME` is set; a shell command in `open` may
  prepare it. `COLORTERM=truecolor` and `LANG=en_US.UTF-8` are set, and `CI`, `NO_COLOR` and `FORCE_COLOR` are removed, so
  the shell that starts a capture does not change the colours. `demo.env` overrides all of these.

Terminal colours (background, foreground, then ANSI 0 to 15):

| Theme | Colours |
|---|---|
| light | `#ffffff` `#1f2328`; `#24292f` `#cf222e` `#116329` `#4d2d00` `#0969da` `#8250df` `#1b7c83` `#6e7781` `#57606a` `#a40e26` `#1a7f37` `#633c01` `#218bff` `#a475f9` `#3192aa` `#8c959f` |
| dark | `#0d1117` `#e6edf3`; `#484f58` `#ff7b72` `#3fb950` `#d29922` `#58a6ff` `#bc8cff` `#39c5cf` `#b1bac4` `#6e7681` `#ffa198` `#56d364` `#e3b341` `#79c0ff` `#d2a8ff` `#56d4dd` `#ffffff` |

**maestro.** One flow per job in a temporary folder.

- `id`, `text` and `label` are escaped, because Maestro reads them as patterns; `label` uses its `text` selector. `nth` is `index`.
- Without `nth`, the flow first asserts that `index: 1` of the target is not visible, so several matches fail.
- `optional` is never written. `scroll.to` is `scrollUntilVisible`. `scroll.by` is a swipe, so its distance is approximate and
  "did not move" cannot be detected.
- `wait`, and the start and end of filming, are HTTP calls from the flow to a server the tool opens on `127.0.0.1` for the run.
  Maestro has no plain wait. One call waits at most 5000 ms; longer waits use several.
- Themes: `xcrun simctl ui <udid> appearance <light|dark>`, or `adb shell cmd uimode night <yes|no>`.
- Maestro 2 is needed (`brew tap mobile-dev-inc/tap && brew install mobile-dev-inc/tap/maestro`). The tool sets
  `MAESTRO_CLI_NO_ANALYTICS`, so Maestro reports no usage.
- `maestro.build` runs once. The tool then reads the app ID in `maestro.appFile`, and fails when it is not `demo.appId`. The app
  is installed on each device before its first flow.
- On a simulator the status bar shows 9:41 and a full battery during the run, so two pictures of one screen are the same file.
- **`type` without `into`.** iOS does not say which field has focus. The flow types and then waits until the text is on the
  screen; if it never is: `nothing is focused to type into`. Use `into` for a field that hides what is typed.
- **`type` with `into`** taps the field and erases up to 200 characters before the cursor, then types.
- `demo.wipesAppData: true` clears the app's data when a screen or journey starts, not at a later `open: /` inside it.

**vscode.** The installed VS Code, started and driven through `playwright-core`'s Electron support. It runs on this Mac and its
window shows on screen. Each job gets its own VS Code: an empty profile, no installed extensions, the extension under
development, a new copy of the workspace, secrets kept in memory only, and a git configuration of its own with the author
`Demo User`. `DEMO=true`, `CAPTURE_STATE_DIR` and `demo.env` reach the extension.

- **`open`** types the title into the command palette and runs the row with exactly that title. Error:
  `no command "<title>" in the command palette`. A later `open` runs another command in the same window.
- **The window** is a `browser` device: its content is exactly `size` at `scale`. The native title bar is left out, because it
  always says "Extension Development Host". A screen too small for the size fails:
  `<device>: the window is <w> x <h>, the device is <w> x <h>. Use a smaller size.`
- **A quiet window.** No welcome page, chat panel, updates, telemetry or tooltips; a view's title buttons always show.
- **Network.** Requests of the extension are not intercepted. Point it at a `demo.services` server through `vscode.settings`.
- **Before a service starts** it checks: `VS Code is not installed. Install it, or set vscode.executable.`,
  `vscode.extension: <main> not found in <path>. Build the extension first.`, `vscode.workspace not found: <path>`.

`playwright`, `vhs`, `maestro` and `vscode` need no protocol lines. Inside the tool they produce the same events, so checks and messages are
the same.

### 5.3 Finding a device

All selected devices are checked before any service or build starts, and **one missing device stops the run**; none is skipped. The
tool never boots, creates, erases or installs a simulator or emulator.

| Case | Error (exit 1) |
|---|---|
| Simulator family | `<device>: no booted <iPhone\|iPad\|iPhone Duo> simulator. Boot one: xcrun simctl boot "<name>"` |
| Simulator by name | `<device>: simulator "<name>" is not booted. Run: xcrun simctl boot "<name>"` |
| Several match | `<device>: <count> booted simulators match (<names>). Set simulator to one of these names.` |
| No emulator | `<device>: no Android emulator is running. Start one: emulator -avd <name>` |
| Several emulators | `<device>: <count> emulators are running (<names>). Set emulator to one of these names.` |
| Named emulator is not running, another is | `<device>: emulator "<name>" is not running. Start it: emulator -avd <name>` |
| Named emulator is a physical phone | `<device>: "<serial>" is a physical device; capture supports emulators only` |
| Both Duo postures in one run | `duo and duo-closed use the same simulator. Fold or unfold it, then run them one at a time with --device.` |
| Screen Recording off | `Screen Recording permission is missing for <terminal>. Allow it in System Settings > Privacy & Security, then restart the terminal.` |
| Resizing failed | `Could not resize the window. Allow Accessibility for <terminal> in System Settings > Privacy & Security.` |
| Program missing | `<program> is not installed. <install command>` |

In `Boot one:` the name is the first installed simulator of that family. Physical devices are out of scope and never selected:
`simctl` lists only simulators, and an `adb` serial must start with `emulator-`.

## 6. Harness protocol, version 1

### 6.1 Starting

One process per device. The harness runs all jobs in order, then ends.

| Driver | Plan | Also in the environment |
|---|---|---|
| `flutter` | `CAPTURE_PLAN` define: the JSON itself | `CAPTURE_DIR`, `demo.env`. Defines: `DEMO=true` and `demo.defines`. |
| `harness` | `CAPTURE_PLAN_FILE`: absolute path of the JSON file (mode 0600, in the run's temporary folder) | `CAPTURE_STATE_DIR`, `DEMO=true`, `demo.env` |

### 6.2 Plan

```json
{
  "protocol": 1,
  "run": "k3v9x2ma",
  "app": "nearsocket",
  "device": { "name": "window", "kind": "offscreen", "size": [500, 760], "scale": 2 },
  "outDir": "/abs/target/capture/.capture-tmp-k3v9x2ma/captures/window",
  "stateDir": "/tmp/stack-capture-k3v9x2ma/state",
  "shotBy": "harness",
  "holdMs": 0,
  "film": { "by": "harness", "fps": 30, "leadMs": 0, "tailMs": 0 },
  "timeouts": { "ready": 30000, "step": 10000, "shot": 10000 },
  "jobs": [
    { "id": "s1", "type": "shot", "name": "home", "theme": "light", "open": "home", "settleMs": 1000, "steps": [], "waitMs": 2000, "file": "home.png" },
    { "id": "j1", "type": "journey", "name": "tour", "theme": "light", "open": "home", "settleMs": 1000,
      "steps": [{ "wait": 1500 }, { "tap": { "id": "nav-requests" } }], "framesDir": "/abs/target/capture/.capture-tmp-k3v9x2ma/frames/tour/light" }
  ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `protocol` | `1` | Unknown value: the harness reports `bad-plan`. |
| `run` | 8 characters, `a-z0-9` | Copied into every event, so old log lines are ignored. |
| `app` | string | |
| `device.name`, `device.kind` | string | From the yaml |
| `device.size`, `device.scale` | optional | From the yaml, defaults filled in |
| `outDir` | absolute path | Where `file` is written |
| `stateDir` | absolute path or `null` | An empty folder for app data. `null` for `flutter`. |
| `shotBy` | `harness`, `host` | `host` for Flutter on the Mac and Android |
| `holdMs` | number | How long the harness keeps the screen still after a `shot` event: 6000 for `host`, else 0 |
| `film.by` | `harness`, `host` | `harness` means frames |
| `film.fps` | `30` | Frame capture rate |
| `film.leadMs`, `film.tailMs` | number | Hold after `journey-start` and after `journey-end`: 3000 and 1000 for `host`, else 0 |
| `timeouts` | map | From the yaml |
| `jobs` | list, 1 or more | In order: light screens, light journeys, dark screens, dark journeys |
| `jobs[].id` | string | Unique in the plan |
| `jobs[].type` | `shot`, `journey` | |
| `jobs[].name`, `theme`, `open` | string | A journey's first step is moved to `open`. |
| `jobs[].settleMs` | number | Wait after `open` |
| `jobs[].steps` | list | As in the yaml; `waitFor` always has `timeoutMs`; `type` is always `{ text, into? }` |
| `jobs[].waitMs`, `file` | `shot` only | `file` is `<screen>.png` or `dark/<screen>.png` |
| `jobs[].framesDir` | `journey` with frames only | Absolute path |

Harnesses must ignore fields they do not know.

### 6.3 Events

A line on **stdout** holding `CAPTURE ` directly followed by a JSON object that runs to the end of the line. Anything may come
before it (`flutter: `, `test capture_harness ... `). Everything else is passed through as log output, stderr included. A line must
be at most 800 bytes, because simulator and Android logs cut long lines; shorten `message` to 400 characters.

```text
CAPTURE {"run":"k3v9x2ma","type":"shot","job":"s1"}
CAPTURE {"run":"k3v9x2ma","type":"journey-start","job":"j1"}
CAPTURE {"run":"k3v9x2ma","type":"journey-end","job":"j1","frames":45}
CAPTURE {"run":"k3v9x2ma","type":"error","job":"j1","step":1,"code":"target-not-found","message":"no element with id \"nav-requests\" within 10000 ms"}
CAPTURE {"run":"k3v9x2ma","type":"done","jobs":2}
```

| Event | Fields (all have `run`, `type`) | Sent when |
|---|---|---|
| `shot` | `job` | `harness`: the picture is taken. `host`: the screen is ready; hold still for `holdMs`. |
| `journey-start` | `job`; optional `windowId` (macOS window number) | The first `open` has settled. Then hold for `leadMs`. |
| `journey-end` | `job`; `frames` (required with frames, else absent) | The last step has ended. Then hold for `tailMs`. |
| `error` | `code`, `message`; `job` and `step` when known. `step` is the index in `jobs[].steps`, or `-1` for `open`. | Something failed. Send one, then stop; send no `done`. |
| `done` | `jobs`: number of finished jobs | After the last job. Then exit with code 0. |

| `code` | Meaning |
|---|---|
| `bad-plan` | The plan is missing, not readable or has another protocol version |
| `not-demo` | The build does not have `DEMO` on. Checked **before** the app starts. |
| `not-ready` | The app was not ready within `timeouts.ready` |
| `target-not-found`, `target-ambiguous` | See section 4 (`nth` too high is `target-not-found`) |
| `unknown-open`, `unknown-action`, `unsupported-step`, `no-focus` | See section 4 |
| `step-failed` | Any other failure of a step, `nothing to scroll`, `scroll did not move` and a timeout included |
| `theme-failed`, `shot-failed` | Changing the theme or taking the picture failed |
| `exception` | Anything not expected, uncaught app errors included |

### 6.4 Rules for a harness

1. Check `protocol` and `DEMO`, start the app, wait for `isReady`.
2. For each job: set the theme if it changed, `open`, wait `settleMs`, run `steps`, then report as above.
3. Put a time limit on every step. Never skip a step, retry a whole job or leave a job out.
4. Catch every failure and send `error`. **Flutter: never use `expect` and never let an exception leave the test body.** A failed
   test leaves `flutter drive` hanging. Set `FlutterError.onError` to send `error` as well, and put it back before the test ends.
5. Frames: write `000000.png`, `000001.png` and so on into `framesDir`, all the same size. The first is the state at
   `journey-start`. The count is the journey's length (section 4) times 30, rounded, and the same plan must give the same count.
   Show a press mark for the first 6 frames after a `tap`.

### 6.5 What the tool does with events

Events must come in plan order. The tool allows each expected event the time its job can need:

| Expected | Time allowed |
|---|---|
| Any job's first event | 5000 + `step` (for `open`) + `settleMs`, then for `shot` also the steps, `waitMs` and `shot` |
| `journey-end` | 5000 + `leadMs` + the steps. Frames: plus 1000 ms for each expected frame (*chosen*; 149 ms measured). |
| The first job | The above plus `startup` |
| After a `shot` or `journey-end` | `holdMs` or `tailMs` is added to the next event |
| `done` | 5000 after the last job |
| Exit after `done` | 60000, because Flutter writes its screenshots then |
| The whole plan | `overall` |

A step counts as: `wait` its value, `waitFor` its `timeoutMs`, `type` in a journey `step` + 60 per character, anything else `step`.

| Problem | Message (exit 1) |
|---|---|
| `error` event | `<device>/<theme>/<screen or journey>, step <n> (<word>): <message>`. `step <n>` counts from 1; for `open` it reads `, open: `; without a job only `<device>: <message>`. In a journey the first `open` is step 1. |
| Nothing in time | `<device>/<theme>/<name>: no answer from the harness within <n> ms` |
| Nothing at all | `<device>: the harness did not start its first job within <n> ms` |
| Overall time | `<device>: not finished within <n> ms (timeouts.overall)` |
| Exit before `done` | `<device>: the harness ended without "done" (exit code <n\|signal>)` |
| Exit code after `done` | `<device>: the harness reported done but exited with code <n>` |
| No exit after `done` | `<device>: the harness did not exit within 60000 ms after "done"` |
| Bad JSON after `CAPTURE {` | `<device>: the harness sent a line that is not valid JSON: <first 200 characters>` |
| Bad or missing field | `<device>: the harness sent an invalid "<type>" event: <reason>` |
| Wrong order, or a wrong `done.jobs` | `<device>: expected <event> for <name>, got <event> for <name>` |
| Flutter prints `EXCEPTION CAUGHT BY FLUTTER TEST FRAMEWORK` | `<device>: the Flutter test failed; see the output above`, 2000 ms later unless an `error` event came first |

A line with another `run` is ignored. An unknown `type` is an error. The first problem decides the message; later ones are printed
as log lines only. Jobs on other devices do not start after a failure.

### 6.6 Stopping

Every command is started as the leader of its own process group. On a failure, a timeout, Ctrl-C, SIGTERM or normal completion:

1. Stop recorders: SIGINT, wait up to 10 s for the file to be finished, then SIGKILL. `scrcpy` ignores signals without a window, so
   it gets SIGKILL directly; its MKV file stays playable.
2. If the harness still runs: SIGTERM to the **process group**, wait 5 s, SIGKILL to the group. If it survives another 2 s:
   `Could not stop process <pid>; stop it by hand.`
3. Stop the captured app: `simctl terminate`, `adb shell am force-stop`, or the process that owned the captured Mac window.
4. Stop services in reverse order: SIGTERM to the group, 10 s, SIGKILL.
5. Restore a changed system theme, delete the temporary folders, release the lock.

This does not depend on the harness, so a failed `expect` inside `flutter drive` cannot hang the tool: an `error` event or the time
limit triggers step 2. A second Ctrl-C sends SIGKILL to all groups at once. A cleanup problem is printed and never hides the first
error.

### 6.7 Filming by the host

`journey-start` starts the recorder: `xcrun simctl io <udid> recordVideo --codec=h264 --force <file>` for a simulator (it is running
once stderr says `Recording started`), `scrcpy --no-playback --no-audio --record-format=mkv` for Android, or the Mac window recorder
from Phase 5. `journey-end` stops it. The clip is cut to start at `journey-start` + `leadMs` and end at `journey-end`, on the host's
clock. Simulator recordings have no new frames while nothing moves, so the last frame is repeated up to the end. `scrcpy` files get
their colour tags rewritten to BT.709 before ffmpeg filters them. The tool takes an `scrcpy` video to start 200 ms after its `Device:`
line.

Recorder not running when the lead ends: `<device>/<theme>/<journey>: the recorder started too late; run it again`.

## 7. Output and checks

### 7.1 Layout

```text
<output>/captures/<device>/<screen>.png          light
<output>/captures/<device>/dark/<screen>.png     dark
<output>/captures/index.json                     what was made
<output>/videos/<journey>/<profile>.<ext>        one file per output
<output>/videos/<journey>/<profile>.jpg          only when the profile has a poster
```

An app with only a dark theme still writes to `dark/`.

- Everything is made in `<output>/.capture-tmp-<run>/`. `captures` and `videos` are replaced by renaming only when **every** check
  has passed, so a failed run keeps the last good output.
  The pictures of a run that fails a check are kept in `<output>/rejected/`. When a harness or service exits early, its last
  lines of output are added to the message. If the second rename fails, the first is undone.
- A full run replaces what the last `index.json` lists and removes listed files that are no longer in the yaml. A filtered run
  replaces only its own files. Files the tool did not list are kept.
- `<output>/.capture.lock` holds the process ID. Error: `Another capture is running for <app> (process <pid>).` A lock of a process
  that is gone is replaced.
- Other folders in `<output>` (`store/`, `youtube/`) are never touched.

### 7.2 index.json

```json
{
  "app": "squadcred-mobile",
  "driver": "flutter",
  "finishedAt": "2026-12-27T10:04:31.000Z",
  "protocol": 1,
  "schema": 1,
  "screenshots": [
    { "device": "iphone", "file": "iphone/dark/home.png", "height": 2622, "kind": "ios-simulator", "screen": "home",
      "sha256": "<64 hex>", "takenAt": "2026-12-27T10:01:12.000Z", "theme": "dark", "width": 1206 }
  ],
  "startedAt": "2026-12-27T10:00:02.000Z",
  "tool": "1.5.0",
  "videos": [
    { "audioCodec": "aac", "bytes": 9120331, "device": "iphone", "durationSeconds": 21.4, "file": "../videos/tour/app-store-iphone.mp4",
      "fps": 30, "height": 1920, "journey": "tour", "kind": "ios-simulator", "madeAt": "2026-12-27T10:04:20.000Z", "poster": null,
      "profile": "app-store-iphone", "sha256": "<64 hex>", "theme": "dark", "videoCodec": "h264", "width": 886 }
  ]
}
```

- `file` and `poster` are relative to `captures/`. `poster` and `audioCodec` are `null` when there is none; a GIF's `videoCodec` is `gif`.
- `startedAt`, `finishedAt`, `tool` and `protocol` describe the last run. After a filtered run, older entries keep their own time.
- `protocol` is 0 when the old Flutter harness was used. Times are UTC. Lists are sorted by device, theme, name; videos by journey, profile.
- It holds no define or environment values, absolute paths, simulator IDs or user names.

### 7.3 Checks

All checks run and all failures are listed, then exit 1. `<shot>` is `<device>/<theme>/<screen>`; `<clip>` is `<journey>/<profile>`.

Pictures are decoded to 8-bit RGBA; fully transparent pixels count as equal. For a `mac-window` taken by the host, the top 28 points
are left out of the blank and same-picture checks, because the title bar is never blank.

| Check | Rule | Message |
|---|---|---|
| Missing | Every shot job has its file | `<shot>: no screenshot was written` |
| Not planned | No other file in the job's folder | `<device>: unexpected file <file>` |
| Readable | A PNG that decodes | `<shot>: not a readable PNG` |
| Blank | At least 99.9 % of pixels are within 2 of the most common colour in every channel (*chosen*) | `<shot>: the picture is blank` |
| Size | `size` x `scale` when the device has a size (not `terminal`) | `<shot>: is <w>x<h>, expected <w>x<h>` |
| Same size | All screens of one device match, except `mac-window` without `size` | `<shot>: is <w>x<h>, but the other screens are <w>x<h>` |
| Posture | Duo: `open` is wider than high, `closed` higher than wide | `<shot>: the Duo is <open\|closed>, expected <open\|closed>` |
| Same picture | Two screens of one device and theme: same size, and at most 0.1 % of pixels differ by more than 8 in any channel (*chosen*). Skipped when either lists the other in `sameAs`. | `<shot>: the same picture as <screen>; if that is right, add sameAs: [<screen>]` |
| Same theme | Light and dark of one screen, same rule. Skipped with `sameInThemes`. | `<device>/<screen>: light and dark are the same picture; if that is right, add sameInThemes: true` |
| Host grab | Finished within `holdMs` | `<shot>: the window grab took longer than <n> ms` |
| No window | The app's window exists | `<shot>: no "<process>" window to capture` |

A filtered run also compares its pictures with the kept ones.

| Video check | Rule | Message |
|---|---|---|
| Frames | Numbered without gaps, one size, count equals `frames` | `<device>/<theme>/<journey>: frame <n> is missing` or `has <n> frames, expected <m>` |
| Blank | Every frame; for a recording, the first, the last and one each second. Same rule as pictures. | `<device>/<theme>/<journey>: blank at <s> s` |
| Still | The checked frames are not all the same picture | `<device>/<theme>/<journey>: nothing moves in the video` |
| Crop | `cover` loses at most 5 % | `<clip>: <w>x<h> loses <n> % when cropped to <w>x<h>; use a device closer to that shape, or fit: contain` |
| Too small | Source at least the profile's size when both are set | `<clip>: the source is <w>x<h>, smaller than <w>x<h>` |
| Too short, too long | Before encoding | `<clip>: is <n> s, must be <min> to <max> s; change the waits in the journey` |
| Result (`ffprobe`) | Size exact; `fps` exact, or within 0.5 for `gif`, which stores delays in 1/100 s; length within 0.1 s; `h264` and `yuv420p`, or `gif`; audio `aac` with 2 channels, or none | `<clip>: <property> is <value>, expected <value>` |
| File size | At most `maxMegabytes` | `<clip>: is <n> MB, at most <max> MB` |
| ffmpeg | Exit code 0 | `<clip>: ffmpeg failed: <last 400 characters>` |

App Store preview rules, checked on 2026-12-26 and enforced through the presets: 15 to 30 s; iPhone 886x1920 or 1920x886; Mac 1920x1080
landscape; at most 30 fps; H.264; stereo AAC when there is audio; at most 500 MB. A 1440x900 Mac window is 16:10 and loses 10 %, so
an `app-store-mac` journey needs a 16:9 device such as `size: [1280, 720]`.

### 7.4 brand-assets 1.3.0

Pictures stay where `captureDir` and `requireCaptures` look, and `index.json` is a file those commands never read. So `store`,
`website` and `youtube` of 1.3.0 work unchanged, on these conditions:

- `app` equals the folder name under `apps/`, and `output` is not set, because 1.3.0 always reads `dist/<folder>/captures`.
- Every screen a card, shot, banner or header uses exists in **both** themes; `iphone` is always needed.
- The names in 3.6 keep their meaning.

When `brand-assets` calls this tool it checks these conditions: `capture.yaml does not fit brand-assets: <reason>`. When an app has both
a `capture.yaml` and a `capture` block: `Both capture.yaml and the capture block in brand-assets.config.json exist; delete the capture block.`
An app with only the block keeps the 1.3.0 behaviour, the first of several booted simulators included.

| `brand-assets.config.json` | `capture.yaml` |
|---|---|
| `capture.dartDefines` | `demo.defines` |
| `capture.devices: ["iphone"]` | `devices: { iphone: { kind: ios-simulator } }`; `macos` is `{ kind: mac-window }` |
| `capture.screens[].name`, `waitMs` | the same |
| `capture.screens[].route` | `open` |
| `capture.screens[].action` | `steps: [{ do: <action> }]` |

`appleHeader`, `featureGraphic`, `store`, `website`, `youtube`, `app` and `brand` compose finished images and stay in
`brand-assets.config.json`.

## 8. Demo data and device safety

### 8.1 Made-up data

- Every picture shows made-up data only, with dates counted back from now. No real account, name, host or token.
- `DEMO=true` is fixed when the app is compiled (Flutter define, build setting, build type), or is the test build itself. It is never
  a user setting. A build without it must behave as before and must not contain a reachable demo sign-in.
- The harness reports `not-demo` before the app starts, so a normal build is never driven.
- In demo mode the app must refuse to start when its backend is not local.

### 8.2 Local addresses only

Any `http`, `https`, `ws` or `wss` URL in `demo.defines`, `demo.env`, `ready.url` or `playwright.baseUrl` must point to `localhost`,
`*.localhost`, `127.0.0.1`, `[::1]` or `10.0.2.2` (the emulator's name for this Mac). Error:
`"<name>" points to <host>; demo data must come from this computer`.

Before a service starts, the ports of these URLs and of `ports` must be free, so a capture never uses someone else's server:

| Case | Error (exit 1) |
|---|---|
| Port in use | `Port <n> is already in use, so "<command>" cannot start. Stop the other program first.` |
| Not ready | `"<command>" was not ready within <n> ms (waiting for <log text or URL>)` |
| Ended early | `"<command>" stopped with exit code <n> before it was ready` |
| Ended during the run | `"<command>" stopped during the capture (exit code <n>)` |

With no services, the port of `playwright.baseUrl` must answer instead: `Nothing answers at <url>. Start it, or add it to demo.services.`

### 8.3 What may be deleted

**The tool never deletes an app's data.** With `wipesAppData: true` the demo build clears its own sandbox, and the tool decides
whether that build may start. It first prints `The demo build clears the data of <app ID> on <device name>.`

| Place | Rule |
|---|---|
| Simulator, emulator | Allowed. The app ID and the named, checked device are the limit. |
| Mac window | The app shares the user's own library, so it is allowed only when the app ID has no data yet, or when an earlier capture created it. |
| `offscreen`, `browser`, `terminal` | `wipesAppData` must be `false`. Data lives in the state folder, a new browser context or `HOME` in the state folder. |

For a Mac window the ID is `PRODUCT_BUNDLE_IDENTIFIER` from `xcodebuild -showBuildSettings` for the debug build. If `demo.appId` is set
and differs: `demo.appId is "<a>", but the build uses "<b>"`. The tool then only looks whether these exist, without reading them:
`~/Library/Containers/<id>`, `~/Library/Application Support/<id>`, `~/Library/Preferences/<id>.plist`.

- None exists: the ID is added to `~/Library/Application Support/stack-capture/owned-apps.json` and the run goes on.
- One exists and the ID is in that file: the run goes on.
- One exists and the ID is not there:
  `Refusing to run on macos: <id> already has data in <path>, and the demo build would clear it. Give the demo build its own app ID.`

Folders the tool itself writes and deletes:

- The run's temporary folder, `<system temp>/stack-capture-<run>/`, with the state folder inside, is new for each run and removed after it.
- `output` is resolved through symbolic links first. It must be inside the project root, and must not be the root, an app folder, a
  parent of an app folder, or inside `.git`: `output "<value>" resolves to <path>, which is not a safe output folder`.
- `demo.env.HOME` must not be the user's home folder: `HOME is your own home folder; use a made-up one`.

A harness must keep all its files in `stateDir` or its own temporary folder, and must not read or write the user's settings, history,
keychain or defaults.

## 9. Examples checked against this document

| | SquadCred | nearsocket |
|---|---|---|
| Validation | Passes. `DEMO: "true"` repeats what the tool adds. | Passes. `harness.steps` and `harness.targets` keep their defaults; all targets are `id`. |
| Services | Port 3001 is found from `API_BASE_URL` and must be free. Ready on the log line. | None; `storage` needs none. |
| Plans | `iphone`: 6 shots and `tour` in light and dark. `macos`: 6 shots. | `window`: 3 light shots and `tour`. |
| Safety | Mac: runs only if the debug app ID has no data that a capture did not create. | Nothing is wiped; data is in `stateDir`. |
| Output | `dist/squadcred-mobile/captures/{iphone,macos}/[dark/]<screen>.png` | `target/capture/captures/window/<screen>.png`, 1000x1520 |
| Videos | `videos/tour/app-store-iphone.mp4`; `videos/tour/readme-clip.mp4`, 480 wide, at most 12 s, and its poster | `videos/tour/web-clip.mp4`, 720x1094, 5.0 s, 150 frames, and its poster |

The shortened SquadCred tour is about 7.5 s, so `run` stops with
`tour/app-store-iphone: is 7.5 s, must be 15 to 30 s; change the waits in the journey`. The length is known only after filming, so
`check` does not report it.

## 10. Existing behaviour, reviewed

"Host" means the tool does it with no yaml key. "Project" means code in the project's harness or app.

### 10.1 Flutter templates and brand-assets capture

| Behaviour | Now |
|---|---|
| `capture_test.dart`: reads `CAPTURE_PLAN`, fails when empty | Plan, `bad-plan` |
| Starts `app.main()` and waits 3 s | Project: `startApp`, `isReady`; `timeouts.ready` |
| Fixed waits, not `pumpAndSettle` | Section 4, Timing |
| Goes to the route, waits 1 s, runs the action, waits `waitMs` or 2 s | `open`, 1000 ms, `steps`, `waitMs` (default 2000) |
| Light walk, then dark walk; brightness test value set and cleared | Job order; project: `setTheme` |
| Mac: prints `CAPTURE_SHOT`, holds 3 s | `shotBy: host`, `holdMs: 3000` |
| `CAPTURE OK` instead of `expect` | `done`, `error` |
| `capture_actions.dart` named actions | `do`, project: `captureActions` |
| `test_driver/integration_test.dart` writes to `CAPTURE_DIR` | Unchanged |
| One of each booted simulator kind; missing ones reported at the end, the rest still run | `simulator`; **changed:** several or none stops the run before it starts |
| `duo` and `duo-closed` on one simulator | `posture`; **changed:** one run each |
| Mac window found by `PRODUCT_NAME`, moved, resized to 1440x900, grabbed without shadow or sound | Host; `size` |
| Resizing failure is a warning; failed grab is only logged | **Changed:** both fail |
| Devices named on the command line | `--device` |

### 10.2 MQTIZER `capture_test.dart`

| Behaviour | Now |
|---|---|
| Requires `kDemoMode` | `DEMO=true`, `not-demo` |
| 6 s startup, connects three demo brokers, waits 2 s | Project: `startApp` and `isReady` |
| Goes through `/` between two brokers | `open: /` with `steps: [{ open: /broker/<id> }]`, or project: `openRoute` |
| Eight seconds for live messages | `waitMs: 8000`, or `waitFor` a message |
| Taps the gear icon (`broker_panel`) | `tap` with an `id` or `label` on the button |
| Continues from the previous screen's state | **Changed:** every screen opens its own route |
| `message_export` pushes a route with the seeded log | `do: openMessageExport` |
| Last `TextFormField`, then "Sensor keyboard" | `tap: { id }`, `wait: 1000`, `tap: { text: Sensor keyboard }` |
| `sparkplug_browse` opens a device only on wide screens | `do: openSparkplug` |
| Theme through the app's own provider | Project: `setTheme` |
| Catches errors, continues, prints `CAPTURE MISSED` | **Changed:** the first `error` stops the run |

### 10.3 MQTIZER `preview_test.dart`, recorders and `demo_mode.dart`

| Behaviour | Now |
|---|---|
| Waits by the clock | Section 4, Timing |
| `PREVIEW START`, 1.5 s hold, `PREVIEW END`, 1 s hold | `journey-start`, `leadMs`, `journey-end`, `tailMs`; the hold is cut off |
| A missing widget skips its step | **Changed:** fails |
| Theme set to dark | `outputs[].theme` |
| `tapAt(20, 120)` closes the sheet | `do: closeSheet`, or `press: back` |
| Drags the first scrollable by 420 | `scroll: { by: 420 }` |
| Routes and waits of the tour | `open`, `wait` |
| `record-ios.ts`: films with `recordVideo`, SIGINT, waits for exit | 6.6, 6.7 |
| `record-ios.ts`: 886x1920, 30 fps, High, CRF 18, silent stereo AAC, faststart | `app-store-iphone` |
| `record-ios.ts`: cuts at 30 s, fails under 15 s | **Changed:** over 30 s also fails |
| `record-android.ts`: finds one device; `scrcpy` to MKV; SIGKILL; colour tag; 720 wide, CRF 28, no sound | `emulator`; 6.6, 6.7; profile extending `web-clip` with `quality: 28` |
| `record-android.ts`: taps by label, waits 15 s for a node | `tap: { label }`, `waitFor` with `timeoutMs: 15000` |
| `record-android.ts`: local broker in its own process group | `demo.services` |
| `record-android.ts`: release APK build and install, start by launcher | `maestro.build`, `maestro.appFile`, `open: /` |
| `record-android.ts`: notification shade, permission dialog, row switch, LAN address, trying several brokers, `--dump`, USB phone | Not covered: the plan leaves out the notification and broker steps, and physical devices are out of scope. MQTIZER keeps its script. |
| `demo_mode.dart`: signs out, skips onboarding, clears and fills storage, relative dates, fake access tokens | Project, `method: storage`, `wipesAppData: true` |
| `demo_mode.dart`: connects to public test brokers | **Not allowed for a new setup:** a broker in `demo.services`, named with the `DEMO_BROKER_HOST` define |

### 10.4 nearsocket

| Behaviour | Now |
|---|---|
| `folder()`: temporary settings folder with config and history | Project, `stateDir`, `method: storage` |
| `Env::only`: no real programs | Project |
| `open()`: initialises the kit, theme and menus, opens the window | Project: harness start and theme |
| `settle()`: run until parked, draw | Harness, after every step |
| `click("nav-requests")` | `tap: { id: nav-requests }` |
| `click(("request", 0))`, `("latest", 0)`, `("hide", email)` | `tap: { id: request, nth: 0 }` and so on; the number for `hide` is the item's position |
| `set(input, value)` | `type: { text, into: { id } }`; needs an ID on the input |
| `simulate_keystrokes("cmd-3")`, `"escape"` | `press: cmd-3`, `press: escape` |
| `try_find(id).is_some()` | `waitFor: { id }` |
| `view.choose(...)`, `view.set_default_model(...)` | `do: chooseProvider`, `do: setDefaultModel` |
| `provider()`: small local server with a fixed answer | Project: fake inside the harness |
| Checks on saved settings, view state, and elements that must be absent | Not capture: they stay unit tests |
| `images.sh`: made-up history timed back from now, port and privacy settings | Project: `demo.rs` |
| `images.sh`: starts the app per page, sleeps 4 s, finds the window, grabs it | `open: home`, `requests`, `privacy` on an `offscreen` device |
| `images.sh`: copies, `hero` and `flow` through Chrome, the case study build | Stays in the script |

### 10.5 saidclean and agentry

| Behaviour | Now |
|---|---|
| `SCREENSHOTS_DIR` turns the test on | `CAPTURE_PLAN_FILE` |
| Made-up history in a temporary folder, defaults only in memory, fakes for speech, permissions and hotkeys | Project, `method: fakes`, `stateDir`, `wipesAppData: false` |
| Fixed dates in 2026 | **Changed:** relative to now |
| Light and dark appearance per window | `themes`; the harness sets the window's appearance |
| Settings tabs and the menu panel | `open: words`, `workflows`, `history`, `menu`: named views |
| Waits 400 ms, selects the tab, waits 800 ms | Harness `open`; `waitMs: 800` |
| Windows sized by their content | `mac-window` without `size` |
| Overlay states, dark only, transparent, animated levels | `open: overlay-listening` and so on, `themes: [dark]`; transparency is kept |
| Window looks active without taking focus; hidden title bar; own window picture | Project |
| File names `words-light.png` | `words.png` and `dark/words.png`; the project's script copies them |
| `capture-tui.py`: runs `agentry tui` in a terminal of fixed columns and rows | `vhs`, `open: agentry tui`, `terminal` with `size` |
| Sets `TERM`, `LANG`, `COLORTERM`, `FORCE_COLOR`; removes `NO_COLOR`, `AGENTRY_ASCII`, `CI` | `demo.env`, with `null` to remove |
| Runs for a number of seconds | `waitMs` or `waitFor` |
| Sends keys every half second from halfway | `press` with `wait: 500` between |
| Writes the raw terminal bytes for another program to draw | Replaced by the PNG from VHS |

`do` functions this review needs: `openMessageExport`, `openSparkplug` and `closeSheet` in MQTIZER; `chooseProvider` and
`setDefaultModel` in nearsocket. SquadCred, `todo-mobile`, saidclean and agentry need none.
