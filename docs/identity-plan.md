# One identity story: Better Auth or Firebase

A new project picks who signs people in, Better Auth or Firebase, and compiles with only that choice. The stack owns
workspaces, invitations, roles and intents for both, so a handler's role check is written once and behaves the same. In a
Firebase project, Firebase checks the person and Better Auth still keeps the user and the session, through the npm plugin
`better-auth-firebase-auth`. This plan covers the backend and the Flutter app. For Firebase, that app also runs on the web and
is the project's web app. It delivers the "One identity story" item in [backlog.md](backlog.md).

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` to `[x]`) when its check passes.
- Branching: one branch for the whole plan, `feat/identity`. Commit, push and merge only when the user asks; at the
  end of each phase, show the "Done when" results and ask "commit?".
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - The Firebase sign-in method (phase 1): it decides which tokens become a session, and a gap lets a stranger in without
    failing visibly.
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

- `services/iam-service` runs Better Auth, with workspaces, invitations, roles and audit on top. `todo-service` asks it who is
  calling through `createIamSessionAuthProvider`. None of that changes for Firebase.
- What differs between the two kinds of project is only how a person proves who they are: `src/lib/auth.ts` (password, social
  links, passkeys, two-factor), `src/lib/email/`, the settings for both, and the app's sign-in screens.

### What the plugin does

Read from the published source of `better-auth-firebase-auth` 2.2.4, and from the installed Better Auth 1.7.32:

- `POST /api/auth/firebase-auth/sign-in-with-google` takes `{ idToken }`, verifies it with `firebase-admin`, finds or creates
  the Better Auth user, and starts a session. `sign-in-with-email` does the same with an `idToken`.
- Neither endpoint checks how the person signed in. That is why Apple works through `sign-in-with-google`, although the README
  lists Apple as not supported. It also means phone, anonymous and custom tokens would be accepted, so we must refuse them.
- The answer holds `session.token`, and the `bearer` plugin accepts it as it is. The answer also carries `set-auth-token`,
  which Better Auth exposes to browsers, so the app's existing `AuthInterceptor` can read it on every platform.
- It links to an existing user by email only when the token's email and that user's email are both verified.
- A token with an unverified email still creates a user and a session when nobody has that email yet.
- `checkRevoked` runs at sign-in only. Sessions that exist keep working after Firebase disables the user or resets a password.
- `firebase-admin` is needed. The `firebase` web SDK is not, as long as `firebaseConfig` is not set.

### Design answers

| Question | Answer | Why |
|---|---|---|
| Where are users, workspaces and roles kept? | In iam-service and Better Auth, for both identities. | todo-service, `createRequireIntent`, `--auth=iam`, member names and the audit feed need no Firebase code. |
| Which tokens become a session? | Only email, Google and Apple tokens with a verified email. We pass the plugin a wrapped `firebaseAdminAuth` whose `verifyIdToken` refuses every other token after verifying it. | The plugin has no such option. Refusing unverified emails also stops someone from registering another person's address first, which would lock the owner out. |
| Which endpoints does the app call? | `sign-in-with-email` for email, and `sign-in-with-google` for Google and Apple. The plugin's phone and password-reset endpoints are off through `disabledPaths`. | Fewer open doors. The Apple path is not promised by the plugin, so an emulator spec guards it. |
| Is Better Auth's own sign-up off in a Firebase project? | Yes: email and password, social links, passkeys, two-factor and email change are not configured. The `admin`, `bearer` and `openAPI` plugins stay. | Two password stores for one person would let one bypass a reset or a block in the other. |
| Who sends verification and password reset mails? | Firebase, from the app, with pages Firebase hosts. | Firebase holds the password. iam-service then needs no SMTP server, queue or Redis. |
| How is a person blocked? | Ban them in Better Auth (`/api/auth/admin/ban-user`). It ends their sessions and refuses new ones. Disabling them in Firebase only stops the next sign-in, so the README tells operators to ban first. | A ban applies at once in iam-service, and within the 60-second cache in todo-service. |
| What happens after a password reset? | At the next sign-in, iam-service ends that person's sessions from before Firebase's `tokensValidAfterTime`, which Firebase moves on a reset. | A reset often follows a stolen password. Until the owner signs in again, an old session stays valid; the README says so. |
| How do user ids work? | Better Auth creates its own id. The Firebase uid is the `accountId` of the `firebase` row in `account`. | This is how the plugin works. It makes moving squadcred and mqtizer5 harder: see "Later follow-ups". |
| How do invitations work? | Same handlers and tokens. Accepting or listing your invites needs a verified email, for both identities. | Today anyone who signs up with an invited address can accept that invite. In a Firebase project every session already has a verified email. |
| Where does the application-wide `admin` role live? | In Better Auth's `user.role`, as today, never in a Firebase custom claim. | One place for both identities. |
| Where do tokens live in the app? | The app keeps the Better Auth session token in `SecureTokenStore`, on the web too. | One path for every platform, and it works when the API is on another domain. On the web a script injected into the page could read it, as it could Firebase's own session, so the host should send a strict Content-Security-Policy. |
| How is it tested without a Firebase project? | Specs and the app use the Firebase Auth emulator with a `demo-` project id. | Demo projects have no live resources, and the Auth emulator needs no Java. |
| What is the web app of a Firebase project? | The Flutter app's web build. The React `todo-ui` stays for Better Auth projects only. | User's decision: Firebase is chosen for cross-platform Flutter apps, so one codebase serves iOS, Android and web. |
| How is the Firebase app configured? | With `flutterfire configure`. The stack commits a demo `lib/firebase_options.dart` for Android, iOS and web at the path the command overwrites. | The command needs a Firebase login and an existing project. The demo file lets a fresh project build and run on the emulator first. |
| How does a project drop the other choice? | Each sign-in method is a folder, and a one-line index file names the active one. `init-project` deletes the other folder, rewrites that line and prunes dependencies. | Both methods stay typechecked and tested in the stack, with no runtime switch in a project. |
| Is `none` a choice? | Not in this plan. | Workspaces, audit and the todo example all need a signed-in user, so `none` is a third product to test. |
| Do the generators get `--identity`? | No. `deployable-service --auth=iam` serves both, and `mobile-app` creates an app without sign-in for either. | `todo-mobile` is the worked sign-in example. A copy in the generator templates would drift from it. |

### The risk of the plugin

It has one main maintainer, about 20 GitHub stars and about 2,400 downloads a month, and it sits in the sign-in path.

- Pin the exact version, `2.2.4`, in the catalog. Update it only by hand: read the source diff, then run the emulator specs.
  Do the same when `better-auth` changes its minor version, because the plugin uses its internals.
- If it is abandoned or breaks, replace it with our own small Better Auth plugin. We use two endpoints and one linking rule, and
  the MIT licence lets us start from its code. With the same paths and the same `account` rows (`providerId` `firebase`,
  `accountId` the uid), neither the app nor the data has to change.

### What a Firebase project gets

- Backend: iam-service with Better Auth sessions, Firebase sign-in, workspaces, members, invitations, roles and audit, including
  sign-ins. Password changes and resets happen in Firebase and are not in the audit feed.
- App: one Flutter app for iOS, Android and web, with email, Google and Apple sign-in, email verification and password reset.
- No `todo-ui`, and with it no Playwright e2e and no Lighthouse budget. A browser test of the Flutter web build takes their
  place. `deployable-web-app` still creates a React app without sign-in, for a marketing site for example.
- Any static host can serve the web build. The plan documents what the host must do, but adds no deploy target.

## Ground rules

- Read `AGENTS.md` first. TypeScript, factory functions, sorted keys, `evlog` for logs. Dependencies are added with pnpm and
  the shared catalog.
- The core never imports a cloud (`pnpm check:layers`). `firebase-admin` is used only in `platforms/gcp/auth-firebase` and
  `services/iam-service/src/lib/sign-in/firebase`, and the plugin only in the second.
- Only iam-service reads Better Auth's collections (`pnpm check:iam-boundary`).
- Every task ships with tests that fail when the code breaks. Never lower a coverage limit. Before a phase closes, run
  `pnpm verify`, `pnpm nx affected -t typecheck,test`, `pnpm test:scripts`, `pnpm check:mutations` and
  `node scripts/checks/docs-lint.mjs`.
- No test uses real Firebase credentials. Follow `platforms/gcp/.claude/skills/firebase-auth-tests/SKILL.md` for unit specs.
- Never log a token, a header or an SDK error object. iam-service must refuse to start when `FIREBASE_AUTH_EMULATOR_HOST` is
  set and `NODE_ENV=production`, because the SDK then accepts unsigned tokens.
- Existing behaviour stays the same for Better Auth, except the verified-email rule in phase 2.
- squadcred, mqtizer5 and DeskMate are read-only here. `AuthProvider`, `Principal`, `createAccessTokenAuthProvider`,
  `createAuthProviderChain` and `createJwtAuthProvider` keep their names and stay in `@gentlemans-stack/auth`.
- Facts to verify in current docs (Context7) before coding: the `sign_in_provider` values of a decoded ID token, the credentials
  `checkRevoked` and `getUser` need outside Google Cloud, the `firebase_auth` and `google_sign_in` APIs, and the iOS, Android and web setup for each.
- FlutterFire CLI facts, checked against 1.5.0 (now installed): the flags are `--project`, `--platforms`, `--out` (default
  `lib/firebase_options.dart`), `--yes`, `--overwrite-firebase-options` and `--service-account`. Outside CI it first asks to
  update itself when a newer version exists, which hangs a script. Pin the version, and never run it in CI: it needs a login.

## Phase 0: Split the auth library

**Value:** A project can use the provider contract without compiling IAM sessions, intent guards or telemetry.
**Done when:** the ground-rule checks pass; `libs/auth/package.json` lists neither observability nor `auth-iam`; no file in
`libs/server-setup` names `auth-iam`; and `rg not_a_member libs/auth/src` finds nothing.

| Done | Task | Model |
|---|---|---|
| [x] | Create `libs/auth-iam` (`@gentlemans-stack/auth-iam`), set up like `libs/auth` with the same coverage limits. Move `iam-session-auth-provider.ts`, `require-intent.middleware.ts` and their specs into it, and drop both from the `libs/auth` index. Keep `requireRole`, the access-token, JWT and dev providers and the chain in `libs/auth`. | claude-agent/sonnet |
| [x] | Remove `libs/observability` from `libs/auth`: `createAuthenticateMiddleware(authProvider, { onFailure })` calls `onFailure` once per refused request. todo-service passes a callback that counts `authFailures` and still starts the counter at zero. Specs cover the callback, and a request without one. | claude-agent/sonnet |
| [x] | Update the `deployable-service` generator and its spec: import `createIamSessionAuthProvider` from `auth-iam` only with `--auth=iam`, and wire `onFailure` only with `--observability=otel`. | claude-agent/sonnet |
| [x] | Point iam-service and todo-service at the two packages: imports, `package.json` through pnpm, then `pnpm nx sync`. Add `libs/auth-iam/src/**` to the `foundation` zone in `.fallowrc.json`. | claude-agent/haiku |
| [x] | Update both package READMEs, `docs/layers.md`, `docs/identity.md`, and the skills that name moved files. Add a changelog entry: the two moved imports, and that a project must pass `onFailure` to keep its auth failure metric. | claude-agent/haiku |

## Phase 1: Firebase sign-in on the backend

**Value:** A Firebase ID token becomes a normal IAM session, and workspaces, roles and todo-service work with it unchanged.
**Done when:** the ground-rule checks and `pnpm nx e2e todo-ui` pass; the emulator specs pass; and, with the index line set to
Firebase, an emulator user signs in, creates a workspace and a todo with the bearer token, and is refused as a viewer.

**Stop condition for the first task:** stop and ask the user when any of its checks fails and the fix needs a change to the
plugin's code, or when they do not all pass within one session. Do not start the other tasks. The fallback to propose is our own
small Better Auth plugin (see "The risk of the plugin").

| Done | Task | Model |
|---|---|---|
| [x] | **Proof.** Add the pinned plugin and `firebase-admin` to iam-service; `platforms/gcp/auth-firebase/firebase.json` with only Auth on port 9099; and a root script `infra:firebase` that runs a pinned `firebase-tools` through `pnpm dlx` for project `demo-gentlemans-stack`. In one emulator spec, with a bare Better Auth instance on `mongodb-memory-server`, show that: an email token and a Google token give a session; `session.token` works as a bearer on `get-session`; `set-auth-token` reaches a trusted browser origin; an unverified email cannot get into an existing account; and a banned user gets no session. Also check that the built service starts with the plugin in its CommonJS bundle. The spec is skipped without `FIREBASE_AUTH_EMULATOR_HOST`. | claude-agent/sonnet |
| [x] | Split sign-in out of `services/iam-service/src/lib/auth.ts`. `createIamAuth` keeps what both share: database, sessions, cookies, rate limiting, the audit hook, `admin`, `bearer` and `openAPI`. Move passwords, social links, passkeys, two-factor, `email/` and the mail queue start-up into `src/lib/sign-in/better-auth/`, with their settings from `config/index.ts`. Each method supplies its Better Auth options, rate limits, audited paths, health data and `stop`. `src/lib/sign-in/index.ts` names the active one in a single line. Setting names, defaults and behaviour stay the same. | claude-agent/sonnet |
| [x] | Build `src/lib/sign-in/firebase/`: the plugin with `checkRevoked` on, and the wrapped `firebaseAdminAuth` that allows only `password`, `google.com` and `apple.com` tokens with a verified email. Turn off Better Auth's own sign-up, mails, email change and account deletion, and the plugin's unused endpoints. Limit sign-in per client IP. After a sign-in, end the person's sessions from before `tokensValidAfterTime`, never the new one. Refuse to start with the emulator in production. Unit specs cover each refused token type, an unverified email, and expired, revoked, disabled and wrong-project tokens. | claude-agent/opus |
| [x] | Extend the emulator spec to the real app: the Apple provider through `sign-in-with-google`, a password reset that ends an old session at the next sign-in, a ban that ends a session at once, and sign-ins in the audit feed. Resolve the session through `createIamSessionAuthProvider`, then check one allowed and one refused intent. | claude-agent/sonnet |
| [x] | Document it in the iam-service README and `.env.example`: project id, credentials outside Google Cloud, the emulator, the first admin (sign in once, then set the role), blocking a person, what a password reset does, and how to update the plugin. Add the plugin, its risk and the fallback to `docs/stack-backend.md`. | claude-agent/haiku |

## Phase 2: Invites need a verified email

**Value:** An invite can only be accepted by someone who has proven they own the address.
**Done when:** the ground-rule checks and `pnpm nx e2e todo-ui` pass, and an unverified user gets `email_unverified` when accepting
an invite.

| Done | Task | Model |
|---|---|---|
| [x] | Add `emailVerified` to `IamSessionClaims`, filled by `session.middleware.ts` and by `createIamSessionAuthProvider`. `invitations.accept` and `acceptMine` refuse an unverified caller with a new `email_unverified` cause in `models/app-error-model`, and `listMine` returns an empty list. Specs cover both states. | claude-agent/sonnet |
| [x] | Show the new refusal in todo-ui with a "verify your email" message, and update the invite e2e specs to verify the invitee through Mailpit. | claude-agent/sonnet |
| [x] | Update the iam-service README, `docs/errors.md` and `docs/identity.md`, including that invites need working mail with Better Auth. Remove the finished half of the invites bullet in `docs/backlog.md`. | claude-agent/haiku |

## Phase 3: Firebase sign-in on iOS and Android

**Value:** The example app signs in with email, Google or Apple through Firebase, then uses the same workspace and todo screens.
**Done when:** `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` pass with either sign-in method active; the app
signs up, verifies and lists workspaces against the emulator on an iOS simulator and an Android emulator; and the README lists
what still needs a check with a real Firebase project (Google and Apple sign-in on a device).

| Done | Task | Model |
|---|---|---|
| [x] | Split sign-in out of `AuthController` in `apps/todo-mobile/lib/core/auth/`. The session part stays shared: `TokenStore`, `AuthInterceptor`, restore through `get-session`, expiry and sign-out. A small `SignInMethod` interface covers email sign-in and sign-up, a sign-out hook, and the optional features (Google, Apple, reset, verification). The current calls move to `core/auth/sign_in/better_auth.dart`, and `core/auth/sign_in/active.dart` names the active one in one line. Existing tests keep passing. | claude-agent/sonnet |
| [x] | Add `firebase_core` and `firebase_auth`, and a demo `lib/firebase_options.dart` for `demo-gentlemans-stack` with Android, iOS and web entries, in the shape `flutterfire configure` writes (`DefaultFirebaseOptions.currentPlatform`). Its values are made up but valid in format. Outside emulator mode the app stops at start-up with "run `flutterfire configure`" when the project id still starts with `demo-`. | claude-agent/sonnet |
| [x] | Build `core/auth/sign_in/firebase.dart` for email: sign-up with a name, a verification mail, sign-in, password reset and sign-out from both Firebase and iam-service. Once the email is verified, refresh the ID token and post it to `/auth/firebase-auth/sign-in-with-email` with a hand-written Dio call, since the plugin's endpoints have no request schema to generate from. Add the two sign-in paths to `AuthInterceptor`, so it stores the token. A 401 signs out of both. Test against a small hand-written fake. | claude-agent/sonnet |
| [x] | Add Google with `google_sign_in`, and Apple with `signInWithProvider(AppleAuthProvider())`, so no extra Apple package is needed. Both post their ID token to `/auth/firebase-auth/sign-in-with-google`. Save Apple's name on the first sign-in and refresh the token before posting it. A cancelled sign-in shows no error, and an address that already uses another method says which kind to use. | claude-agent/sonnet |
| [x] | Show the Google and Apple buttons and "Forgot password" only when the active method offers them. Add a "Verify your email" screen with resend and "I have verified", which also opens after a restart when Firebase knows the person but there is no session yet. Widget tests cover both methods. | claude-agent/sonnet |
| [x] | Add `--dart-define=AUTH_EMULATOR=true`, which is ignored in release builds, and the "Sign in with Apple" capability on iOS. | claude-agent/sonnet |
| [x] | `flutterfire configure` writes `google-services.json`, which today makes `scripts/flutter/build-bundles.mjs` upload Crashlytics symbols. Make that upload depend on `firebase_crashlytics` in the pubspec instead. Cover both cases with a test. | claude-agent/haiku |
| [x] | Document the setup in the app's README: install a pinned `flutterfire_cli`, `firebase login`, then `flutterfire configure --project=<id> --platforms=android,ios,web` in the app folder, and which files it writes. Add what it does not do: enable the three sign-in methods, the Google URL scheme on iOS, the SHA-1 key on Android, and Apple's setup. Say that an Apple private relay address only matches an invite sent to that address. | claude-agent/haiku |

## Phase 4: The Flutter app on the web

**Value:** A Firebase project's web app is the same Flutter app, with email, Google and Apple sign-in against the same backend.
**Done when:** with Firebase sign-in active, `pnpm nx run todo-mobile:build-web` passes; the browser test signs up, reloads,
is still signed in, and lists workspaces and todos; Google and Apple popups work by hand against the emulator's sign-in page; the
iOS and Android checks of phase 3 still pass; and the README lists the popup checks that need a real Firebase project.

| Done | Task | Model |
|---|---|---|
| [x] | Add the web platform to `apps/todo-mobile` with `flutter create --platforms=web .`, and a `build-web` target like the one the `mobile-app` generator writes. Turn on web icons in `brand.targets.json` and run `pnpm brand`. Build with `--no-web-resources-cdn`, and check that no font comes from a CDN. | claude-agent/sonnet |
| [x] | Add a `run-web` target that serves on port 4200, the origin both services trust by default, and that uses the worktree's `UI_PORT` when set. Check sign-in and a todo call from the browser with the default `IAM_SERVICE_TRUSTED_ORIGINS` and `TODO_SERVICE_TRUSTED_ORIGINS`. | claude-agent/sonnet |
| [x] | On the web, sign in with Google and Apple through `signInWithPopup`, and never call `google_sign_in`. Open the popup directly from the tap so browsers allow it. A closed popup shows no error; a blocked one says how to allow it. The session token goes through the same interceptor and `SecureTokenStore` as on a phone; check that both work in a release web build, which needs HTTPS or `localhost`. Tests cover the web and native paths. | claude-agent/sonnet |
| [x] | Make the example's screens usable in a browser: limit the form and list width, submit sign-in with Enter, support password managers through autofill hints, and keep the page on reload and with the back button. Confirm that `lib/`, including the generated clients, imports no `dart:io`; it has none today. | claude-agent/sonnet |
| [x] | Add an `integration_test` for the web that runs in Chrome through `flutter drive` against iam-service, todo-service and the Auth emulator. It covers email sign-up, verification through the emulator's API, reload, workspaces, todos and sign-out. | claude-agent/sonnet |
| [x] | Document the web setup in the app's README. Firebase: authorized domains, including `localhost`, which new projects no longer list. Apple: a Service ID, the return URL `https://<project-id>.firebaseapp.com/__/auth/handler`, a private key, and the mail relay sender. Hosting: the two trusted-origin settings, base URLs through `--dart-define`, that anything in `env/.env` becomes public, and the Content-Security-Policy and opener policy that popups need. | claude-agent/sonnet |

## Phase 5: Choose the identity at project creation

**Value:** `init-project --identity=better-auth` or `--identity=firebase` gives a project with only that choice, and CI proves it.
**Done when:** CI generates both projects, and in each one `pnpm verify`, the tests, `pnpm test:scripts` and docs-lint pass, with
and without `--drop-example`. The Better Auth project contains no `firebase-admin`,
`better-auth-firebase-auth` or `firebase_auth`; the Firebase project contains no `todo-ui`, passkey or SMTP code in iam-service,
and its Flutter web build and browser test
pass (`--drop-example` removes the Flutter app in both kinds of project, so that run skips them).

| Done | Task | Model |
|---|---|---|
| [x] | Write `scripts/project/lib/identity.mjs`: for each identity, the paths to delete, the index line to set, and the text edits. Firebase removes `sign-in/better-auth`, `apps/todo-ui` and `better_auth.dart` in the app. Better Auth removes `sign-in/firebase`, `platforms/gcp/auth-firebase`, its test skill, the emulator script, `firebase.dart` in the app, `firebase_options.dart` and the Flutter `web/` folder with its targets, browser test and icon setting. Fail when a listed path is missing, so the list cannot go stale. Test on a fixture folder. | claude-agent/sonnet |
| [x] | Move the unused-dependency logic out of `removeDocsSite` in `scripts/project/init-project.mjs` into a shared, tested helper covering `package.json`, the pnpm catalog, `allowBuilds` and `.fallowrc.json`. The docs-site removal must give the same result as before. | claude-agent/sonnet |
| [x] | Add `--identity` to `init-project.mjs`: a prompt, `better-auth` as the default, validation, the choice in the `--dry-run` output, and removal before the first install. Prune `pubspec.yaml`, `swagger_parser.yaml`, `.env.example` and the iOS capability too. For Firebase, set `e2e-project` to empty and drop the budgets job in `ci.yml`, since both name todo-ui. At the end, print the `flutterfire configure` command as the next step, with the platforms filled in. | claude-agent/sonnet |
| [x] | Make `deployable-service --platform=gcp` add `auth-firebase` only when that package exists. Cover both cases in the generator spec. | claude-agent/haiku |
| [x] | Add a CI job with one run per identity: export the checkout to a temporary folder, run `init-project`, then run the "Done when" checks there. The Firebase run starts the emulator, so the emulator specs run too, then builds the Flutter web app and runs its browser test on the demo options. The browser test must also run in a generated project's own CI, in place of the todo-ui e2e. Run it when iam-service, the auth packages, todo-mobile or `scripts/project` change. The job belongs to the stack, so `init-project` removes it. | claude-agent/sonnet |
| [x] | Add the question to the `setup-project` skill and its eval case. Update `docs/ci-cd.md`, and rebuild `docs/scripts.md` with `pnpm docs:scripts`. Ask before running `pnpm eval:skills`. | claude-agent/haiku |

## Phase 6: Document both choices and close the item

**Value:** Someone starting a project can compare the two, pick one and find its setup in one place.
**Done when:** docs-lint and `pnpm docs:build` pass; `docs/identity.md` covers both identities; both generated projects still pass
the phase 5 job; and the backlog lists only the follow-ups.

| Done | Task | Model |
|---|---|---|
| [ ] | Rewrite `docs/identity.md`: what both share first, then one section per identity, and a short comparison (web app, two-factor, passkeys, mails, audit, blocking a person, where passwords live). `init-project` drops the section that was not chosen. Update its two diagrams, following `docs/DOC_TEMPLATE.md`. | claude-agent/sonnet |
| [ ] | Update `README.md`, `docs/overview.md`, `docs/generators.md`, `docs/stack-backend.md` and the identity rules in `AGENTS.md`. | claude-agent/haiku |
| [ ] | Replace the backlog item with the follow-ups listed below, add the changelog entry, save the design as a trail learning that replaces the outdated IAM one, and delete this plan. | claude-agent/haiku |

## Later follow-ups

- Move squadcred, mqtizer5 and DeskMate onto the stack packages. What this plan keeps possible:
  - **User ids are the main cost.** Both apps identify people by Firebase uid, and iam-service uses Better Auth's own ids.
    Moving to iam-service means creating a Better Auth user and a `firebase` account row per person, then rewriting every
    stored uid, or keeping a uid lookup through `account.accountId`. Test it on a copy of the data first.
  - **squadcred** stores the uid as the user's `_id`. It can take a smaller step first: swap its own token check for
    `platforms/gcp/auth-firebase`, which this plan leaves unchanged, and keep its uids.
  - **mqtizer5** stores the uid as `firebaseAuthID` next to its own user id, and already uses `auth-firebase`. It also has its
    own `workspaces` collection and roles, so it needs a data migration or its own `resolveRole`, which `createRequireIntent`
    accepts.
  - **DeskMate** can stop excluding `libs/auth`, since the core no longer needs observability or `not_a_member`.
- Admin screens for a Firebase project, in the Flutter app.
- A deploy target for the Flutter web build.
- Flutter web for Better Auth projects.
- Deleting an account in the app: the Firebase user, the Better Auth user, memberships and the Apple token. The App Store requires this for apps that
  create accounts, so a Firebase project needs it before release.

## Out of scope

- Phone sign-in, anonymous sign-in, and Firebase two-factor.
- Switching an existing project from one identity to the other, or running both in one project.
- `--identity=none`, and an `--identity` flag on the generators.
- Google and Apple sign-in for Better Auth, for now.
- React screens for Firebase sign-in, recovery or administration.
- Running `flutterfire configure` from `init-project` or CI, and Firebase projects per environment (flavors).
- Changing a person's email address in a Firebase project. The plugin does not update it, so invites keep matching the old one.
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
| 2026-12-25 | Planner: Better Auth projects do not get the Flutter web build, because they have todo-ui. |
| 2026-12-25 | User: use the npm plugin `better-auth-firebase-auth` 2.2.4 instead of our own identity adapter. |
| 2026-12-25 | Replaced by the plugin: the `IdentityAdapter` contract, our own `get-session` for Firebase tokens, the `iamUsers` collection and the uid as user id. |
| 2026-12-25 | Planner: only email, Google and Apple tokens with a verified email become a session, because the plugin itself checks neither the sign-in method nor, for new users, the email. |
| 2026-12-25 | Planner: a person is blocked with a Better Auth ban, because disabling them in Firebase leaves their sessions open. |
| 2026-12-25 | Planner: Firebase sends verification and reset mails, and Better Auth's own sign-up is off in a Firebase project. |
| 2026-12-25 | Correction: an earlier version said CORS hides `set-auth-token` from browsers. Better Auth's `bearer` plugin exposes it, so the Flutter web app can use it. |
| 2026-12-25 | Planner: `none` and generator flags are left out, for the reasons in "Design answers". |
| 2026-12-25 | Planner: password reset and email verification are in the Firebase app, because without them a person would be locked out or unable to accept invites. |
| 2026-12-25 | User: a person in a Firebase project must verify their email before they can enter the app. |
| 2026-12-25 | Proof passed with plugin 2.2.4: 6 emulator specs, and the built iam-service starts and loads the plugin. `firebase` (web SDK) is imported only when `firebaseConfig` is set. |
| 2026-12-25 | User asked to see the emulator, so its web page is on at port 4000 next to Auth on 9099. |
| 2026-12-25 | The plugin's unused endpoints are removed rather than listed in `disabledPaths`, so one added by a later version stays closed. |
| 2026-12-25 | Old sessions are ended just before the new one is written, not after. If they can't be checked, the sign-in fails with a 503 and no session. |
| 2026-12-25 | User confirmed the added rule: a sign-in gets a 409 when the person's linked Firebase account has moved to another email address. |
| 2026-12-25 | For the README task: deleting a Firebase user must also remove the Better Auth user, or a later owner of that address gets the old account. `checkRevoked` needs real credentials; verify the exact role first. |
| 2026-12-25 | For phase 3: when Firebase or the credentials are down, the plugin answers 401, not 503, so the app must not sign the person out on a 401 from the sign-in endpoints. |
| 2026-12-25 | Phase 1 done. With the index line set to Firebase, both built services ran against the emulator: an owner created a workspace and a todo with the bearer token, and a viewer got 403. |
| 2026-12-25 | Phase 2: the check is in the `accept` and `acceptMine` handlers, before the repository is called, so a refused accept never uses the invite. `listMine` returns nothing for an unverified address, so it cannot show that an invite exists. The flag is `emailVerified` on the claims, from Better Auth's `user.emailVerified` (or the token's `email_verified` once Firebase is active). |
| 2026-12-25 | Phase 3: a 401 from a Firebase sign-in endpoint shows a message and signs nothing out, because the plugin also answers 401 when Firebase or its credentials are down. A 401 on any other request signs out of IAM and Firebase. |
| 2026-12-25 | Phase 3: Apple's name needs no app code. `firebase_auth` 7.2.0 passes it to Firebase with the iOS credential. A cancelled Apple sheet is `canceled` on iOS and `web-context-canceled` in the browser flow. |
| 2026-12-25 | Phase 3: iOS builds with Swift Package Manager. Firebase stopped publishing to CocoaPods in October 2026, so it is not turned off although the first download is slow. |
| 2026-12-25 | Phase 4: the pages under home are child routes, opened with `context.go`, so the browser's address changes and a reload keeps the page. The splash carries the asked-for address in `from`. |
| 2026-12-25 | Phase 4: the sign-in call starts before storage is cleared, because a browser opens a popup only while the tap is handled. |
| 2026-12-25 | Phase 4: the app bundles Inter under the family name `Roboto` too, or Flutter's web engine downloads Roboto from Google. |
| 2026-12-25 | Phase 4: Flutter's test binding neither writes nor reads the browser's address, so the browser test hands it over itself. Three runs with two reloads. |
| 2026-12-25 | Phase 4: a release build under the documented Content-Security-Policy, against the emulator, needs three inline-script hashes. |
| 2026-12-25 | Phase 4: nothing is fetched from Google's font server. The app bundles a monochrome emoji font for the browser and points `fontFallbackBaseUrl` at itself, so a script no bundled font has shows as boxes. |
| 2026-12-25 | Phase 4: Biome ignores a Flutter app's whole folder, and the mobile-app generator adds each new one. |
| 2026-12-25 | Phase 5: the specs and Flutter tests that any sign-in needs moved off Better Auth's folder onto test-only sign-ins, and `AuthController` now requires a method. Without this the other project lost or broke them. |
| 2026-12-25 | Phase 5: `account-audit.ts` keeps its passkey and two-factor path names in both projects. "No passkey code" means the plugin and its package. |
| 2026-12-25 | Phase 5: the checks live in `scripts/checks/check-identity.mjs`, so they run locally as they do in CI (`identity.yml`, four runs: each identity with and without the example). |
| 2026-12-25 | Phase 5: two phase 4 breaks were found and fixed: a brand test still expected two fonts, and a skill named `apps/todo-mobile`, which failed docs-lint after `--drop-example`. |
