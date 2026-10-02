---
name: flutter-quality-gate
description: "Run the Flutter quality checks for a mobile app under apps/ (e.g. apps/todo-mobile) and fix common issues. Use when verifying Dart code, before finishing a task that touched a mobile app, fixing analyzer warnings, or running Flutter tests."
user-invocable: true
---

# Flutter Quality Gate

Run everything through Nx (replace `todo-mobile` with the app's Nx project name):

```bash
pnpm nx run todo-mobile:format        # dart format lib test
pnpm nx run todo-mobile:analyze       # flutter analyze (runs pub-get and design-tokens:generate first); must be clean
pnpm nx run todo-mobile:test          # flutter test
pnpm nx run design-tokens:generate-check   # when tokens.json or any theme file changed
```

## Procedure

1. Format, then analyze, then test. Fix every error and warning; don't silence lints.
2. Replace deprecated `withOpacity(...)` with `withValues(alpha: ...)`.
3. Never hand-edit `lib/core/theme/app_tokens.g.dart` or `assets/fonts/`; edit `ui-libs/design-tokens/src/tokens.json` and regenerate.

## Diff review before finishing

- **Theme:** colors, radii, and text styles come from `Theme.of(context)` or `AppTokens`, not literals inside widgets.
- **Errors:** a new `catch` never silently discards its error; bind it and handle it, or comment why silence is correct.
