# One identity story: Better Auth or Firebase

A new project picks who signs people in, Better Auth or Firebase, and compiles with only that choice. The stack owns
workspaces, invitations, roles and intents for both, so a handler's role check is written once and behaves the same. This
plan covers the backend and the Flutter app. For Firebase, that app also runs on the web and is the project's web app. It delivers the "One identity story" item in [backlog.md](backlog.md).

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` to `[x]`) when its check passes.
- Branching: one branch for the whole plan, `feat/identity-choice`. Commit, push and merge only when the user asks; at the
  end of each phase, show the "Done when" results and ask "commit?".
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - The identity adapter contract (phase 1): every later phase builds on it, and a wrong auth boundary can pass the tests.
  - The Firebase adapter (phase 2): it verifies credentials, and a mistake lets a stranger in without failing visibly.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`. Harness: OpenCode, the
  `subagent` tool with its `model` parameter.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Sonnet rows run
  inline.
- **Haiku and Opus rows run as subagents.** The brief must stand alone: the task row, the files, the "Done when" check, the
  ground rules below and, for Opus, its reason. The coordinator reviews the diff, runs
  `pnpm nx affected -t typecheck,test`, then ticks the box.
- **Batch:** consecutive Haiku rows on nearby files go to one subagent; a lone one-file Haiku row runs inline. Subagents on
  the same files run one after another.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## The design

### What exists today

- `libs/auth/src/provider.ts` already defines the shared contract (`AuthProvider`, `Principal`), and
  `platforms/gcp/auth-firebase` already implements it. The backlog's "they do not share a contract" is out of date. The gap
  is everything after sign-in.
- `services/iam-service` uses Better Auth in few places: `src/lib/auth.ts`, `session.middleware.ts`, `account-audit.ts`,
  `email/`, the `/api/auth` mount in `create-app.ts`, and the name lookup in `handlers/members.ts`. The workspace and
  invitation handlers only need a user id and an email.
- `todo-service` knows IAM only as a URL: `createIamSessionAuthProvider` calls `get-session` and reads the answer.
- Workspace members are stored with a plain string `userId`, so a Firebase uid fits without a schema change.

### Design answers

| Question | Answer | Why |
|---|---|---|
| Where are workspaces and roles served for Firebase? | In `iam-service`, behind an identity adapter. The Firebase adapter also answers `GET /api/auth/get-session`, in the shape Better Auth uses. | todo-service, `createRequireIntent` and `--auth=iam` stay identical in both kinds of project. Only iam-service loads `firebase-admin`. |
| How does a Firebase uid map to a user record? | The uid is the user id. iam-service keeps a record in its own `iamUsers` collection, with `_id` = uid, created on the first verified request. | No mapping lookup. squadcred already keys users by uid, and mqtizer5 stores the uid as `firebaseAuthID`, so both can move later. |
| Who owns that collection? | iam-service, in `src/lib/identity/firebase/user.repository.ts`, not a `domains/` package. | It is the counterpart of Better Auth's collections. One folder to delete, and no clash with the `domains/user-domain` in squadcred and mqtizer5. |
| How do invitations work? | Same handlers and tokens. Accepting or listing your invites needs a verified email, for both identities. | Today anyone who signs up with an invited address can accept that invite without proving they own it. Firebase email sign-up has the same hole. The backlog already plans this rule. |
| Where does the application-wide `admin` role live? | In `iamUsers.role`, never in a Firebase custom claim. Sign-up never grants it; an operator sets the first one, as today. | The stack owns roles, and a change applies without waiting for a new token. |
| How is an account blocked in Firebase? | Disable it in Firebase. iam-service verifies with `checkRevoked`, so it is refused on the next uncached check. | No second ban flag to keep in step. todo-service may still trust a cached answer for up to 60 seconds, as today. |
| How is it tested without a Firebase project? | Unit specs mock the SDK. Integration specs and the app use the Firebase Auth emulator with a `demo-` project id. | Demo projects have no live resources, and the Auth emulator needs no Java. |
| What is the web app of a Firebase project? | The Flutter app's web build. The React `todo-ui` stays for Better Auth projects only. | User's decision: Firebase is chosen for cross-platform Flutter apps, so one codebase serves iOS, Android and web. |
| Where do tokens live on the web? | In the Firebase SDK, which keeps its session in the browser's IndexedDB. The app asks it for an ID token per request and stores none itself. | `SecureTokenStore` keeps its key in the browser next to the data, so it adds no protection from injected script. Either way such a script can use the session, so the web host should send a strict Content-Security-Policy. |
| Does Better Auth get the Flutter web build? | No. `init-project` removes `web/` from a Better Auth project. | It has todo-ui. Its mobile sign-in also reads the `set-auth-token` response header, which CORS does not expose to a browser today. |
| How is the Firebase app configured? | With `flutterfire configure`. The stack commits a demo `lib/firebase_options.dart` for Android, iOS and web at the path the command overwrites. | The command needs a Firebase login and an existing project: it looks the project up and stops when it is missing. The demo file lets a fresh project build and run on the emulator first. |
| How does a project drop the other choice? | Each identity is a folder, and a one-line index file names the active one. `init-project` deletes the other folder, rewrites that line and prunes dependencies. | Both adapters stay typechecked and tested in the stack, with no runtime switch in a project. |
| What about projects that use `sync-from-stack`? | They list or exclude `libs/auth-iam` and `platforms/gcp` in `stack-sync.json`. No script change. | `paths` and `exclude` already do this. |
| Is `none` a choice? | Not in this plan. | Workspaces, audit and the todo example all need a signed-in user, so `none` is a third product to test. The split in phase 0 already gives a project without IAM a small core. |
| Do the generators get `--identity`? | No. `deployable-service --auth=iam` serves both, and `mobile-app` creates an app without sign-in for either. | `todo-mobile` is the worked sign-in example. A copy in the generator templates would drift from it. |

### What a Firebase project gets

- Backend: iam-service with Firebase sign-in, workspaces, members, invitations, roles and audit, and todo-service unchanged.
- App: one Flutter app for iOS, Android and web, with email, Google and Apple sign-in, email verification and password reset by
  mail. Firebase sends those mails and hosts their pages, so iam-service needs no SMTP server or Redis.
- No `todo-ui`, and with it no Playwright e2e and no Lighthouse budget. A browser test of the Flutter web build takes their
  place. `deployable-web-app` still creates a React app without sign-in, for a marketing site for example.
- Any static host can serve the web build. The plan documents what the host must do, but adds no deploy target.
- Audit: workspace events only. Firebase does not report sign-ins or password changes to iam-service.

## Ground rules

- Read `AGENTS.md` first. TypeScript, factory functions, sorted keys, `evlog` for logs. Dependencies are added with pnpm and
  the shared catalog.
- The core never imports a cloud (`pnpm check:layers`). `firebase-admin` is used only in `platforms/gcp/auth-firebase` and
  `services/iam-service/src/lib/identity/firebase`.
- Only iam-service reads identity collections (`pnpm check:iam-boundary`): Better Auth's, and `iamUsers`.
- Every task ships with tests that fail when the code breaks. Never lower a coverage limit. Before a phase closes, run
  `pnpm verify`, `pnpm nx affected -t typecheck,test`, `pnpm test:scripts`, `pnpm check:mutations` and
  `node scripts/checks/docs-lint.mjs`.
- No test uses real Firebase credentials. Follow `platforms/gcp/.claude/skills/firebase-auth-tests/SKILL.md` for unit specs.
- Never log a token, a header or an SDK error object. iam-service must refuse to start when `FIREBASE_AUTH_EMULATOR_HOST` is
  set and `NODE_ENV=production`, because the SDK then accepts unsigned tokens.
- Existing behaviour stays the same for Better Auth, except the verified-email rule in phase 1.
- squadcred, mqtizer5 and DeskMate are read-only here. `AuthProvider`, `Principal`, `createAccessTokenAuthProvider`,
  `createAuthProviderChain` and `createJwtAuthProvider` keep their names and stay in `@gentlemans-stack/auth`.
- Facts to verify in current docs (Context7) before coding: the fields of a decoded ID token, the credentials `checkRevoked`
  needs outside Google Cloud, the `firebase_auth` and `google_sign_in` APIs, and the iOS, Android and web setup for each.
- FlutterFire CLI facts, read from the installed 1.4.0: the flags are `--project`, `--platforms`, `--out` (default
  `lib/firebase_options.dart`), `--yes`, `--overwrite-firebase-options` and `--service-account`. Outside CI it first asks to
  update itself when a newer version exists, which hangs a script. Pin the version, and never run it in CI: it needs a login.

## Phase 0: Split the auth library

**Value:** A project can use the provider contract without compiling IAM sessions, intent guards or telemetry.
**Done when:** the ground-rule checks pass; `libs/auth/package.json` lists neither observability nor `auth-iam`; no file in
`libs/server-setup` names `auth-iam`; and `rg not_a_member libs/auth/src` finds nothing.

| Done | Task | Model |
|---|---|---|
| [ ] | Create `libs/auth-iam` (`@gentlemans-stack/auth-iam`), set up like `libs/auth` with the same coverage limits. Move `iam-session-auth-provider.ts`, `require-intent.middleware.ts` and their specs into it, and drop both from the `libs/auth` index. Keep `requireRole`, the access-token, JWT and dev providers and the chain in `libs/auth`. | claude-agent/sonnet |
| [ ] | Remove `libs/observability` from `libs/auth`: `createAuthenticateMiddleware(authProvider, { onFailure })` calls `onFailure` once per refused request. todo-service passes a callback that counts `authFailures` and still starts the counter at zero. Specs cover the callback, and a request without one. | claude-agent/sonnet |
| [ ] | Update the `deployable-service` generator and its spec: import `createIamSessionAuthProvider` from `auth-iam` only with `--auth=iam`, and wire `onFailure` only with `--observability=otel`. | claude-agent/sonnet |
| [ ] | Point iam-service and todo-service at the two packages: imports, `package.json` through pnpm, then `pnpm nx sync`. Add `libs/auth-iam/src/**` to the `foundation` zone in `.fallowrc.json`. | claude-agent/haiku |
| [ ] | Update both package READMEs, `docs/layers.md`, `docs/identity.md`, and the skills that name moved files. Add a changelog entry: the two moved imports, and that a project must pass `onFailure` to keep its auth failure metric. | claude-agent/haiku |

## Phase 1: Put Better Auth behind an adapter

**Value:** iam-service's workspaces work with any identity, and an invite can only be accepted by someone who owns the address.
**Done when:** the ground-rule checks and `pnpm nx e2e todo-ui` pass; no file in `services/iam-service/src` outside
`lib/identity/better-auth` imports `better-auth`; and an unverified user gets `email_unverified` when accepting an invite.

| Done | Task | Model |
|---|---|---|
| [ ] | Define `IdentityAdapter` in `services/iam-service/src/lib/identity/identity-adapter.ts`: `resolveCaller(headers)` returning a `Principal` or `undefined`, `findUsers(ids)` returning id, email and name, the `/api/auth` mount with its OpenAPI document, `logExclude`, `getHealthData` and `stop`. Make `session.middleware.ts` depend only on `resolveCaller`, keeping its two rejection causes, its metrics and its fail-closed handling. Specs use a fake adapter. | claude-agent/opus |
| [ ] | Move `auth.ts`, `account-audit.ts` and `email/` into `src/lib/identity/better-auth/`, with their specs' imports updated. No behaviour change. | claude-agent/haiku |
| [ ] | Build the Better Auth adapter there, including the mail queue start-up now in `main.ts`. Add `src/lib/identity/index.ts`, whose single export line names the active adapter. `main.ts`, `create-app.ts`, `handlers/implementers.ts` and `handlers/members.ts` use only the adapter. | claude-agent/sonnet |
| [ ] | Split `src/lib/config/index.ts`: shared settings stay, and the auth, email and Redis settings move to `identity/better-auth/config.ts`. Variable names and defaults do not change. | claude-agent/sonnet |
| [ ] | Add `emailVerified` to `IamSessionClaims`, filled by the adapter and by `createIamSessionAuthProvider`. `invitations.accept` and `acceptMine` refuse an unverified caller with a new `email_unverified` cause in `models/app-error-model`, and `listMine` returns an empty list. Specs cover both states. | claude-agent/sonnet |
| [ ] | Show the new refusal in todo-ui with a "verify your email" message, and update the invite e2e specs to verify the invitee through Mailpit. | claude-agent/sonnet |
| [ ] | Update the iam-service README, `docs/errors.md` and `docs/identity.md`, including that invites need working mail with Better Auth. Remove the finished half of the invites bullet in `docs/backlog.md`. | claude-agent/haiku |

## Phase 2: Firebase sign-in on the backend

**Value:** With the Firebase adapter active, a Firebase ID token works on iam-service and todo-service, with the same workspaces
and roles.
**Done when:** the ground-rule checks pass; the shared adapter suite passes for both adapters; and, with the emulator running
and the index line set to Firebase, a token from the emulator creates a workspace and a todo, while a viewer's create is refused.

| Done | Task | Model |
|---|---|---|
| [ ] | Add the emulator: `platforms/gcp/auth-firebase/firebase.json` with only Auth on port 9099, and a root script `infra:firebase` that runs a pinned `firebase-tools` through `pnpm dlx` with project `demo-gentlemans-stack`. | claude-agent/haiku |
| [ ] | Write `identity/firebase/user.repository.ts` on the `iamUsers` collection: `_id` (uid), `email`, `name`, `image`, `role` (default `user`) and timestamps. `upsertFromToken` writes only when the profile changed, survives two first requests at once, never changes `role`, and keeps a stored name when the token has none (Apple). Add `findByIds`. Specs use `mongodb-memory-server`. | claude-agent/sonnet |
| [ ] | Add an optional `resolveRoles(owner)` to `createFirebaseAdminAuthProvider`, defaulting to no roles so existing callers see no change. Add `iamUsers` to `scripts/checks/check-iam-boundary.mjs`, with a test. | claude-agent/sonnet |
| [ ] | Build `identity/firebase/`, with its config and adapter. `resolveCaller` verifies with `checkRevoked`, upserts the user, and takes `emailVerified` from the token and roles from the record. `GET /api/auth/get-session` returns the caller with `session.expiresAt` set to the token's expiry, and `null` when there is no valid token. Refuse the emulator in production. Specs cover expired, revoked, disabled, wrong-project and missing tokens, and an unreachable Firebase. An app spec checks that a trusted browser origin may send `Authorization` to `get-session`, and that another origin may not. | claude-agent/opus |
| [ ] | Write one adapter suite and run it for both adapters: sign-in state, member names, every role against its intents, invitations with a verified, unverified and wrong email, and the admin role on the principal. | claude-agent/sonnet |
| [ ] | Add an emulator spec that runs only when `FIREBASE_AUTH_EMULATOR_HOST` is set: create a user, read the session through `createIamSessionAuthProvider`, disable the user, and see the refusal. | claude-agent/sonnet |
| [ ] | Document the settings in `.env.example` and the iam-service README: project id, credentials outside Google Cloud, the emulator, and how an operator sets the first admin. Update the auth-firebase README and `docs/platforms.md`. | claude-agent/haiku |

## Phase 3: Firebase sign-in on iOS and Android

**Value:** The example app signs in with email, Google or Apple through Firebase, then uses the same workspace and todo screens.
**Done when:** `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` pass with either adapter active; the app
signs up, verifies and lists workspaces against the emulator on an iOS simulator and an Android emulator; and the README lists
what still needs a check with a real Firebase project (Google and Apple sign-in on a device).

| Done | Task | Model |
|---|---|---|
| [ ] | Define `AuthBackend` in `apps/todo-mobile/lib/core/auth/auth_backend.dart`: restore, email sign-in and sign-up, sign-out, the current token, what to do after a 401, and the optional features a backend offers (Google, Apple, reset, verification). Move the IAM calls, the token store and the `set-auth-token` handling into `core/auth/better_auth/`. `core/auth/identity.dart` names the active backend in one line. Existing tests keep passing. | claude-agent/sonnet |
| [ ] | Add `firebase_core` and `firebase_auth`, and a demo `lib/firebase_options.dart` for `demo-gentlemans-stack` with Android, iOS and web entries, in the shape `flutterfire configure` writes (`DefaultFirebaseOptions.currentPlatform`). Its values are made up but valid in format. Outside emulator mode the app stops at start-up with "run `flutterfire configure`" when the project id still starts with `demo-`. | claude-agent/sonnet |
| [ ] | Build `core/auth/firebase/` for email: sign-in, sign-up with a name, a verification mail, password reset and sign-out. Send a fresh ID token on each request, and call `get-session` after sign-in so the server creates the user. On a 401, refresh once and sign out only when Firebase says the account is disabled or its session ended. Test against a small hand-written fake. | claude-agent/sonnet |
| [ ] | Add Google with `google_sign_in`, and Apple with `signInWithProvider(AppleAuthProvider())`, so no extra Apple package is needed. Save Apple's name on the first sign-in and refresh the token after it. A cancelled sign-in shows no error. | claude-agent/sonnet |
| [ ] | Show the Google and Apple buttons, "Forgot password" and "Verify your email" (with resend and "I have verified") only when the active backend offers them. Widget tests cover both backends. | claude-agent/sonnet |
| [ ] | Add `--dart-define=AUTH_EMULATOR=true`, which is ignored in release builds, and the "Sign in with Apple" capability on iOS. | claude-agent/sonnet |
| [ ] | `flutterfire configure` writes `google-services.json`, which today makes `scripts/flutter/build-bundles.mjs` upload Crashlytics symbols. Make that upload depend on `firebase_crashlytics` in the pubspec instead. Cover both cases with a test. | claude-agent/haiku |
| [ ] | Document the setup in the app's README: install a pinned `flutterfire_cli`, `firebase login`, then `flutterfire configure --project=<id> --platforms=android,ios,web` in the app folder, and which files it writes. Add what it does not do: enable the three sign-in methods, the Google URL scheme on iOS, the SHA-1 key on Android, and Apple's setup. Say that an Apple private relay address only matches an invite sent to that address. | claude-agent/haiku |

## Phase 4: The Flutter app on the web

**Value:** A Firebase project's web app is the same Flutter app, with email, Google and Apple sign-in against the same backend.
**Done when:** with the Firebase backend active, `pnpm nx run todo-mobile:build-web` passes; the browser test signs up, reloads,
is still signed in, and lists workspaces and todos; Google and Apple popups work by hand against the emulator's sign-in page; the
iOS and Android checks of phase 3 still pass; and the README lists the popup checks that need a real Firebase project.

| Done | Task | Model |
|---|---|---|
| [ ] | Add the web platform to `apps/todo-mobile` with `flutter create --platforms=web .`, and a `build-web` target like the one the `mobile-app` generator writes. Turn on web icons in `brand.targets.json` and run `pnpm brand`. Build with `--no-web-resources-cdn`, and check that no font comes from a CDN. | claude-agent/sonnet |
| [ ] | Add a `run-web` target that serves on port 4200, the origin both services trust by default, and that uses the worktree's `UI_PORT` when set. Check sign-in and a todo call from the browser with the default `IAM_SERVICE_TRUSTED_ORIGINS` and `TODO_SERVICE_TRUSTED_ORIGINS`. | claude-agent/sonnet |
| [ ] | On the web, sign in with Google and Apple through `signInWithPopup`, and never call `google_sign_in`. Open the popup directly from the tap so browsers allow it. A closed popup shows no error; a blocked one says how to allow it. The session comes from the Firebase SDK, and nothing is written to `SecureTokenStore`. Tests cover the web and native paths. | claude-agent/sonnet |
| [ ] | Make the example's screens usable in a browser: limit the form and list width, submit sign-in with Enter, support password managers through autofill hints, and keep the page on reload and with the back button. Confirm that `lib/`, including the generated clients, imports no `dart:io`; it has none today. | claude-agent/sonnet |
| [ ] | Add an `integration_test` for the web that runs in Chrome through `flutter drive` against iam-service, todo-service and the Auth emulator. It covers email sign-up, verification through the emulator's API, reload, workspaces, todos and sign-out. | claude-agent/sonnet |
| [ ] | Document the web setup in the app's README. Firebase: authorized domains, including `localhost`, which new projects no longer list. Apple: a Service ID, the return URL `https://<project-id>.firebaseapp.com/__/auth/handler`, a private key, and the mail relay sender. Hosting: the two trusted-origin settings, base URLs through `--dart-define`, that anything in `env/.env` becomes public, and the Content-Security-Policy and opener policy that popups need. | claude-agent/sonnet |

## Phase 5: Choose the identity at project creation

**Value:** `init-project --identity=better-auth` or `--identity=firebase` gives a project with only that choice, and CI proves it.
**Done when:** CI generates both projects, and in each one `pnpm verify`, the tests, `pnpm test:scripts` and docs-lint pass, with
and without `--drop-example`. The Better Auth project contains no `firebase-admin` or `firebase_auth`; the Firebase project
contains no `better-auth` and no `todo-ui`, and its Flutter web build and browser test
pass (`--drop-example` removes the Flutter app in both kinds of project, so that run skips them).

| Done | Task | Model |
|---|---|---|
| [ ] | Write `scripts/project/lib/identity.mjs`: for each identity, the paths to delete, the index line to set, and the text edits. Firebase removes `identity/better-auth`, `apps/todo-ui` and the Better Auth mobile backend. Better Auth removes `identity/firebase`, `platforms/gcp/auth-firebase`, its test skill, the emulator script, the Firebase mobile backend, `firebase_options.dart` and the Flutter `web/` folder with its targets, browser test and icon setting. Fail when a listed path is missing, so the list cannot go stale. Test on a fixture folder. | claude-agent/sonnet |
| [ ] | Move the unused-dependency logic out of `removeDocsSite` in `scripts/project/init-project.mjs` into a shared, tested helper covering `package.json`, the pnpm catalog, `allowBuilds` and `.fallowrc.json`. The docs-site removal must give the same result as before. | claude-agent/sonnet |
| [ ] | Add `--identity` to `init-project.mjs`: a prompt, `better-auth` as the default, validation, the choice in the `--dry-run` output, and removal before the first install. Prune `pubspec.yaml`, `swagger_parser.yaml`, `.env.example` and the iOS capability too. For Firebase, set `e2e-project` to empty and drop the budgets job in `ci.yml`, since both name todo-ui. At the end, print the `flutterfire configure` command as the next step, with the platforms filled in. | claude-agent/sonnet |
| [ ] | Make `deployable-service --platform=gcp` add `auth-firebase` only when that package exists. Cover both cases in the generator spec. | claude-agent/haiku |
| [ ] | Add a CI job with one run per identity: export the checkout to a temporary folder, run `init-project`, then run the "Done when" checks there. The Firebase run starts the emulator, so the emulator spec runs too, then builds the Flutter web app and runs its browser test on the demo options. The browser test must also run in a generated project's own CI, in place of the todo-ui e2e. Run it when iam-service, the auth packages, todo-mobile or `scripts/project` change. The job belongs to the stack, so `init-project` removes it. | claude-agent/sonnet |
| [ ] | Add the question to the `setup-project` skill and its eval case. Update `docs/ci-cd.md`, and rebuild `docs/scripts.md` with `pnpm docs:scripts`. Ask before running `pnpm eval:skills`. | claude-agent/haiku |

## Phase 6: Document both choices and close the item

**Value:** Someone starting a project can compare the two, pick one and find its setup in one place.
**Done when:** docs-lint and `pnpm docs:build` pass; `docs/identity.md` covers both identities; both generated projects still pass
the phase 5 job; and the backlog lists only the follow-ups.

| Done | Task | Model |
|---|---|---|
| [ ] | Rewrite `docs/identity.md`: what both share first, then one section per identity, and a short comparison (web app, two-factor, passkeys, mails, audit, where user data lives). `init-project` drops the section that was not chosen. Update its two diagrams, following `docs/DOC_TEMPLATE.md`. | claude-agent/sonnet |
| [ ] | Update `README.md`, `docs/overview.md`, `docs/generators.md`, `docs/stack-backend.md` and the identity rules in `AGENTS.md`. | claude-agent/haiku |
| [ ] | Replace the backlog item with the follow-ups listed below, add the changelog entry, save the design as a trail learning that replaces the outdated IAM one, and delete this plan. | claude-agent/haiku |

## Later follow-ups

- Move squadcred, mqtizer5 and DeskMate onto the stack packages. What this plan keeps possible:
  - **squadcred** already keys users by uid and uses only names that stay in `@gentlemans-stack/auth`. It swaps its own token
    check for `platforms/gcp/auth-firebase`.
  - **mqtizer5** already uses `auth-firebase`. It has its own `workspaces` collection and roles, so it needs a data migration
    or its own `resolveRole`, which `createRequireIntent` accepts.
  - **DeskMate** can stop excluding `libs/auth`, since the core no longer needs observability or `not_a_member`.
- Admin screens for a Firebase project, in the Flutter app.
- A deploy target for the Flutter web build.
- Flutter web for Better Auth projects.
- Deleting a Firebase account in the app, with its memberships and Apple token. The App Store requires this for apps that
  create accounts, so a Firebase project needs it before release.

## Out of scope

- Phone sign-in, anonymous sign-in, and Firebase two-factor.
- Switching an existing project from one identity to the other, or running both in one project.
- `--identity=none`, and an `--identity` flag on the generators.
- Google and Apple sign-in for Better Auth, for now.
- React screens for Firebase sign-in, recovery or administration.
- Running `flutterfire configure` from `init-project` or CI, and Firebase projects per environment (flavors).
- Other Firebase products (Firestore, Storage, Crashlytics), and a Cloud Run deploy config for iam-service.

## Open questions

None.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-25 | User: Firebase stays an option for new projects, next to Better Auth. |
| 2026-12-25 | User: the stack owns workspaces and roles for both; Firebase only signs people in, and role checks are written once. |
| 2026-12-25 | User: the first delivery covers backend and mobile. Firebase web sign-in, recovery and admin screens are out. Changed the same day: see the Flutter web row. |
| 2026-12-25 | User: sign-in methods are email, Google and Apple. No phone sign-in. |
| 2026-12-25 | User: identity is chosen at project creation, and a project compiles with only its choice. |
| 2026-12-25 | User: start by splitting `libs/auth`; `libs/server-setup` must not bring in IAM code. |
| 2026-12-25 | User: squadcred, mqtizer5 and DeskMate move much later, not in these phases. |
| 2026-12-25 | User: one branch for the whole plan. |
| 2026-12-25 | User: accepting an invite needs a verified email with both identities. |
| 2026-12-25 | User: Google and Apple sign-in are for Firebase only, for now. |
| 2026-12-25 | User: a Firebase project's web app is Flutter web, and it is in the first delivery with all three sign-in methods. todo-ui is for Better Auth projects only. |
| 2026-12-25 | User: Firebase app configuration comes from the FlutterFire CLI, not from hand-written setup. |
| 2026-12-25 | Planner: `flutterfire configure` cannot run without a real project, so a committed demo options file stands in until it is run. |
| 2026-12-25 | Planner: Better Auth projects do not get the Flutter web build. |
| 2026-12-25 | Planner: iam-service serves both identities behind an adapter and answers `get-session` for Firebase tokens, so other services do not change. |
| 2026-12-25 | Planner: the Firebase uid is the user id, in an `iamUsers` collection that only iam-service reads. |
| 2026-12-25 | Planner: `none` and generator flags are left out, for the reasons in "Design answers". |
| 2026-12-25 | Planner: password reset and email verification are in the Firebase app, because without them a person would be locked out or unable to accept invites. |
