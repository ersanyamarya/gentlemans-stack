# Starter master list

Everything needed before Gentleman's Stack is offered to everyone as a starting point. Draft of 2026-12-29, not started. It is
a list, not a task plan: each part gets its own plan before work starts.

## What a user can choose

| | Web product | App product |
| --- | --- | --- |
| Main app | One web app: landing page and dashboard on the same address | One Flutter app: Android, iOS, macOS and web |
| Website | Part of the same app | A separate web app, marketing only |
| Sign-in | Better Auth | Chosen at creation: Firebase, exchanged for a Better Auth session in `iam-service`, or Better Auth with Google, Apple, GitHub and Discord |
| Admin | In the dashboard | None until the backoffice web app exists |
| Launch | First, as a beta | Second; the homepage says "coming" until then |

Decided on 2026-12-29:

- Windows, Linux and the backoffice web app come later.
- New projects install the shared TypeScript code from npm.
- The sync engine is part of the Flutter app's own code. There is no Dart package.
- When a record changed on the server after an offline edit was made, the server refuses the edit and the app tells the user.
- `iam-service` and the workspace and audit packages are copied source. A project can leave them out.
- The design system and the email templates are copied into each project, not installed. The plan is in
  [starter-plan.md](starter-plan.md).

Decided on 2026-12-31: the app product offers both sign-in methods. A project has one and cannot switch.

## 1. Packages

- [ ] Let a project name workspaces (team, space), or leave sign-in and workspaces out.
- [ ] `design-system`, with its form builder, and `email-templates` are copied source that the project owns. So are design tokens.
- [ ] Publish every package on each release, so all are at the same version.

## 2. The init tool

- [ ] `init-project` asks web or app product. Web sets Better Auth; app asks which sign-in.
- [ ] Shared packages are installed from npm, not left in the new project as source.
- [ ] Web product: remove the Flutter app and its scripts, targets and CI jobs. `--skip-mobile` only skips renaming it today.
- [ ] App product: keep a marketing-only web app. Choosing Firebase removes the web app today, and choosing Better Auth removes
  parts the Flutter app needs.
- [ ] Keep the todo example optional in both.
- [ ] CI creates each kind of project from scratch, then installs, type-checks, tests and builds it.
- [ ] A command brings later changes to copied config and workflows. The design system, email templates and `iam-service` are
  left out unless the user chooses them, sees the changes and confirms twice.

## 3. Web product, to beta

- [ ] Data migrations, and a guide for backup and restore.
- [ ] A deploy setup for `iam-service`. `todo-service` has one for Cloud Run.
- [ ] Refuse an edit made on an old version of a record, instead of overwriting the newer one. The sync engine needs this too.
- [ ] Idempotency in generated create and update endpoints. Only `todo.create` has it.
- [ ] Close the open items of the IAM security review in [backlog.md](backlog.md), or list them on the website.
- [ ] Send workspace invitations by mail.
- [ ] Build one small product from scratch with the init tool, and fix what goes wrong.

## 4. Flutter foundation

SquadCred and mqtizer both use `flutter_riverpod`, `hive_ce`, `retrofit` and `easy_localization`. `todo-mobile` uses none of
them, so the starter app moves to these first.

| Part | Take the approach from |
| --- | --- |
| Sync engine and offline cache | the `flutter-sync-engine` skill, mqtizer and SquadCred (below) |
| Create, edit and delete todos through the sync engine | the skill's "add a synced entity" steps |
| Workspaces: create, edit, members, roles, invitations | mqtizer `lib/features/workspace` |
| Profile, avatar and settings | mqtizer |
| Delete account, with a restore period, then a purge on the server | SquadCred `account-deletion.ts` |
| English and German | both |
| Phone and desktop layouts | mqtizer `lib/core/layouts` |
| Onboarding | both |
| Demo mode for screenshots | both |
| macOS target, and both sign-in methods tested on it | not tried in the stack |
| Better Auth sign-in in the app: Google, Apple, GitHub and Discord, also in the web build | not tried in the stack |
| Linking providers, and revoking Apple's token without Firebase | not tried in the stack |
| Sign-in on a real Android phone, and on the web in Safari and Firefox | open in the backlog |
| Release signing, separate development and production settings, a deploy target for the web build | open in the backlog |

Only the foundation moves. Product code (MQTT, workouts, scores) does not.

### The sync engine

It lives in the starter app, and the `mobile-app` generator writes the same files into a new app. Two designs exist today:

| | Status on each record | Outbox |
| --- | --- | --- |
| Used by | `flutter-sync-engine` skill (agentry-labs), mqtizer | SquadCred |
| How | A saved record is marked as waiting to be created, updated or deleted | Each write is a separate entry, sent in order |
| Fits | Records that people create, edit and delete | Actions, such as "attend" or "complete" |

Proposed: the skill's design as the base, since most screens edit records, with SquadCred's safeguards added. An app adds an
outbox only when it has actions whose order matters.

- [ ] Put the skill's design into the starter app, with todos and workspaces as the working examples.
- [ ] Add from SquadCred: an idempotency key per write, growing delays between retries, a retry when the app reopens or the
  connection returns, and a visible list of waiting and refused changes.
- [ ] Add from mqtizer: a wipe of local data when the account changes, and the question when guest data meets an existing account.
- [ ] Send the `Idempotency-Key` header that `libs/idempotency` reads. SquadCred sends the key in the request body.
- [ ] Keep server keys longer than a write can wait offline. The default is 24 hours; a later retry could apply twice.
- [ ] Send the version of the record that was edited, and refuse the write when it is out of date. This needs the server work in
  part 3.
- [ ] Work with both sign-in methods, without importing Firebase in the engine.
- [ ] Tests for the cases the skill lists, run for the starter app and for a generated one.
- [ ] Update the `flutter-sync-engine` skill to match, so apps outside the stack get the same engine.

## 5. App product's website

- [ ] A marketing-only web app: landing page, privacy policy, terms, and account deletion and restore pages.
- [ ] Store links and store pictures from `brand-assets` and `capture`.
- [ ] A blog, as in mqtizer (optional).

## 6. Homepage and docs

- [ ] Replace "not published yet" on the homepage and in the README.
- [ ] The homepage tool offers the two products and builds the matching command (`apps/docs/src/lib/quick-start.ts`).
- [ ] New pages: choosing a product, using the packages in an existing project, upgrading, and the sync engine.
- [ ] Update the pages that describe `sync-from-stack` or downloading: README, `ci-cd.md`, `brand.md`, `stack-tooling.md`.
- [ ] Say plainly what is missing: billing, notifications, file upload, and admin screens for the app product.
- [ ] Badges: `powered-by` for projects built on the stack, `uses-tools` for projects that use only some packages.

## 7. Agent skills and prompt

- [ ] One public skill that starts a new project, or adds packages to an existing one, in Claude Code, OpenCode and others.
- [ ] A short prompt on the homepage that tells an agent to use that skill, with a copy button.
- [ ] A repo skill for adding a synced record to a Flutter app, built from `flutter-sync-engine` so the two do not drift apart.
- [ ] Update `add-flutter-page` for the new app structure.
- [ ] Review the other Flutter skills in agentry-labs against the starter app: `flutter-lib-refactor`, `flutter-logging-strategy`,
  `flutter-quality-gate`, `flutter-brand-icons`, `flutter-bundle-google-fonts` and `flutter-device-scripts-setup`.
- [ ] Test each skill (this makes paid model calls, so ask first).

## 8. Move the existing projects, then delete the sync script

- [ ] SquadCred: review and commit the move that is waiting.
- [ ] Twelve projects still have a `stack-sync.json`: `arya-folio`, `commit-gpt`, `OpenCouch`, `netwrite`, `DeskMate`, `heimstream`,
  `router_radar`, `murmur`, `nearpane`, `immich-photo-cleaner`, `nisha-portfolio` and mqtizer.
- [ ] mqtizer needs its own plan: it has its own workspaces and roles, and stores Firebase user ids.
- [ ] Delete `sync-from-stack.mjs` and everything that mentions it.
- [ ] Add the right badge to each project's README.

## Order

1. Packages (1) and the init tool for the web product (2).
2. The web beta (3), with its docs (6), skill and prompt (7).
3. The Flutter foundation (4), sync engine first, then the marketing website (5).
4. The app product in the init tool, the homepage and the skill.
5. Later: backoffice web app, Windows and Linux, billing, notifications, file upload.

Moving existing projects (8) can run alongside. The sync script goes when the last of the twelve has moved.
