# CLAUDE.md: apps/todo-mobile (Flutter app)

Scoped guidance for this app; the repo-wide [CLAUDE.md](../../CLAUDE.md) still applies. Nx project `todo-mobile`,
package `todo_mobile`, app id `com.sanyamarya.gentlemansstack` on Android, iOS and macOS (`.dev` added for the default
`development` flavor; README, "Development and production").

- Run tasks through Nx: `pnpm nx run todo-mobile:analyze|test|format|run`. `analyze` must be clean before work is done.
- The app also runs in a browser (`run-web`, `build-web`, `e2e-web`; see the README). Keep `lib/` free of `dart:io`.
- Layout is feature-first: `lib/core/` (theme, auth, config, router, logging, layouts, localization, `providers.dart`),
  `lib/features/<name>/`, shared widgets in `lib/widgets/` once two features need them. `lib/data/api/` is generated from
  `schemes/` by `pnpm nx run todo-mobile:codegen` (`sync-api` first refreshes the schemes); never hand-edit it.
- **Texts:** every key goes in both `assets/translations/en.json` and `de.json`. Read it in `build` with `context.tr('key')`.
  `test/translations_test.dart` checks the keys. Adding a language and a sidebar destination: `docs/adding-a-mobile-app.md`.
- **Base URLs** come from `--dart-define`, then `env/.env` (gitignored; template `env/.env.example`), then the local
  fallback, all in `ApiConfig`. Never hardcode a URL elsewhere, and keep `env/` a folder asset: a missing `.env` listed as
  a file asset breaks `flutter test` and every build.
- **Running on a device or emulator:** pass `IAM_BASE_URL` and `TODO_BASE_URL` with `--dart-define` every time, with the host
  for that platform (README, "Pass the URLs for the platform you run on"). Do not rely on or edit `env/.env` for it.
- **Auth:** the session token lives only in `TokenStore` and the auth interceptor; never log it, put it in an exception
  message or show it. Screens and controllers read `authProvider` and the API providers in `lib/core/providers.dart`
  with `ref`, not globals; the router reads the session the same way.
- **Theme:** colors, radii, text styles and motion come from `lib/core/theme/`. `app_tokens.g.dart` and `assets/fonts/` are generated from
  `ui-libs/design-tokens`; edit `tokens.json` and run `pnpm nx run design-tokens:generate`. No color or radius literals in widgets.
- Dart is formatted with `dart format` only; Biome does not touch this directory.
- Factory functions over classes applies to TypeScript packages; follow normal Flutter widget conventions here.
