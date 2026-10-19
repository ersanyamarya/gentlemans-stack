# Flutter target preset

Every Flutter app under `apps/` gets the same Nx targets from `nx-plugin:mobile-app`. Targets that wrap a Flutter CLI call
run the CLI directly; targets with logic call one script in `scripts/flutter/`, so the logic lives in one place and each
target stays a one-line call.

## Always

| Target          | Runs                                                        | Notes                                                          |
| --------------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| `pub-get`       | `flutter pub get`                                           | Input: `pubspec.yaml`                                          |
| `analyze`       | `flutter analyze`                                           | Must be clean                                                  |
| `format`        | `dart format lib test`                                      | Writes                                                         |
| `format-check`  | `dart format --set-exit-if-changed lib test`                | CI form of `format`                                            |
| `test`          | `flutter test`                                              |                                                                |
| `run`           | `flutter run`                                               | Continuous; needs a device or simulator                        |
| `refresh`       | `flutter clean && flutter pub get`                          | Use after native or plugin changes                             |
| `build-check`   | `scripts/flutter/build-check.mjs`                           | Debug build of every platform the app has                      |
| `run-all`       | `scripts/flutter/run-all.mjs`                               | Debug build on every connected phone and this Mac              |
| `build-release` | `scripts/flutter/build-release.mjs`                         | Release build on every connected device and this Mac           |
| `bundle`        | `scripts/flutter/build-bundles.mjs`                         | Store artifacts: `.aab`, `.ipa`, Mac `.pkg`                    |
| `rename-app`    | `scripts/flutter/rename-app.mjs --name "<Name>"`            | Display name on every platform folder the app has              |

`analyze`, `test`, `run` and the builds depend on `pub-get` and `design-tokens:generate`.

## Per platform

Chosen with `--platforms` (default `ios,android`). A target exists only when its platform does.

| Target        | Platform | Runs                    |
| ------------- | -------- | ----------------------- |
| `build-apk`   | android  | `flutter build apk`     |
| `build-ios`   | ios      | `flutter build ios`     |
| `build-macos` | macos    | `flutter build macos`   |
| `build-web`   | web      | `flutter build web`     |

## Opt-in

| Target     | Flag           | Runs                                    | Needs                                              |
| ---------- | -------------- | --------------------------------------- | -------------------------------------------------- |
| `sync-api` | `--syncApi`    | `scripts/flutter/sync-api-schema.mjs`   | A running backend; `swagger_parser` in the app     |
| `codegen`  | `--codegen`    | `scripts/flutter/codegen.mjs`           | `build_runner` in the app                          |
| `generate-assets` | `--generateAssets` | `scripts/flutter/generate-assets.mjs` | `flutter_launcher_icons.yaml`, `flutter_native_splash.yaml`, artwork in `assets/icon/` |

## Generator flags

```bash
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name> --platforms=ios,android,web,macos --syncApi --codegen
```

`--platforms` also passes to `flutter create`, so the platform folders match the targets.

## Existing apps

The three existing apps run the same `.mjs` scripts as the stack. Each keeps its own `DEFAULT_APP` in `scripts/flutter/lib/app.mjs`. The copies are manual until the Phase 5 sync.

- `wemove-mobile` and `mqtizermqtt_client`: `generate-assets` runs the same script as the stack.
- `desk_mate`: `generate-assets` added (it has both YAML configs).
- `desk_mate` (Nx name `desk-mate`): has no `codegen` (no build_runner). `bundle` is present, but it signs the Android build with the debug key until `android/key.properties` exists, so Play rejects the upload. The script warns about this.

## generate-assets

`--generateAssets` adds the target to a new app. Before this step, wemove and mqtizer had it inline, and DeskMate had none.

Regenerates the app icons and splash screens from the artwork in `assets/icon/`, using the YAML config in the app root. `flutter_launcher_icons` writes launcher icons for every platform folder. `flutter_native_splash` writes the splash screens, including the Android 12 splash. It overwrites committed platform files, so run it when the artwork changes, not on every build. That is why it stays opt-in.

## Why a script, not a shell line

A target becomes a script when it does more than one thing or needs to read the app (its bundle id, which platforms it
has). Scripts take `--dry-run`, which prints the commands without running them.
