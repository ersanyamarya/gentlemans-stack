# Starter plan

Gentleman's Stack becomes a starting point anyone can use. A person picks a web product or an app product, runs one command (or
gives an agent one prompt), and gets a project that installs the shared code from npm and owns the rest. The web product ships
first, as a beta, in Phase 8. The app product, with an offline sync engine in its Flutter app and a marketing website, ships in
Phase 18.

Scope and decided points come from [starter-master-list.md](starter-master-list.md). The table "Where each item is covered" near
the end maps every item to a phase.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) when its check passes. The tick goes in the
  commit that finishes the task, once the user has asked for that commit.
- **Harness:** OpenCode running Claude Code. Subagents run through the `subagent` tool with its `model` parameter.
- **Each of these needs the user's explicit yes, every time:** a commit, a push, a pull request merge, a tag, an npm publish, a
  deploy of the docs site, any install, and any paid model run such as `pnpm eval:skills`. A yes covers that one action.
- **Branching:** one branch, `feat/starter`, cut from `main`. It reaches `main` only at the two release points, by pull request:
  - *Phase 8, web beta* (proposed version 1.5.0) and *Phase 18, app product* (proposed 1.6.0).
  - Why it must: `.github/workflows/release.yml` refuses a tag whose commit is not on `main`.
  - After each merge, recreate `feat/starter` from the updated `main` under the same name, because the merge may be a squash. Check
    first that nothing is uncommitted.
  - Between release points, merge `main` into the branch at the start of each phase, so the final pull request stays small in
    conflicts.
  - Merging also deploys the docs site when docs changed (`docs.yml` runs on `main`). Ask for one yes that names both effects.
- **Rehearsals** run against the local registry described in [ci-cd.md](ci-cd.md#releasing), with throwaway npm settings. Never run
  `first-publish --trust` in a rehearsal.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - *Phase 5, the write protocol:* phones in the field keep speaking it, and the server, generators, web app and sync engine all
    build on it.
  - *Phase 6, the migration runner:* it changes production data, and a half-finished or repeated run is hard to undo.
  - *Phase 9, the browser sign-in handoff:* it passes a session through a link that another app or the browser history can see.
  - *Phase 11, the sync engine specification:* an error loses people's offline changes without a message, and every generated app
    copies it.
  - *Phase 14, account deletion and purge:* it erases people's data for good and touches sign-in.
  - *Phase 19, the mqtizer identity plan:* it rewrites the user ids of real accounts.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`. In-between rows =
  `gemini-helium-low` through the `agy` CLI. Trivial rows = `freellmapi/auto:coder`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). `claude-agent/sonnet`
  rows run inline, unless they are in a batch.
- **`claude-agent/haiku` and `claude-agent/opus` rows run as subagents.** The brief must stand alone: task row, exact file paths,
  "Done when" check and, for `claude-agent/opus`, its reason. The coordinator reviews the diff, runs the checks in "Ground rules",
  then ticks the box.
- **Workers edit only their row's files.** They never run git or the shared test suite; the coordinator does both.
- **Group small rows:** consecutive `claude-agent/haiku` rows on nearby files go to one subagent; a lone one-file row runs inline.
  Subagents on the same files run one after another.
- **Batches:** rows with the same marker in a phase share no files and run at the same time, `claude-agent/sonnet` rows as
  subagents too. Unmarked rows run in order. Review and test after the whole batch.
- **Pools:** check each pool when its phase starts. If one is missing, use the row's fallback and log it.
- **`agy` rows:** copy the row's files and run `agy usage --json` first. If `remaining_fraction` is under 0.25, run the row on
  `claude-agent/sonnet`. If the row fails or times out, restore the copies, then run it on `claude-agent/sonnet`. Command, from the
  repo root: `agy -p "<brief>" --model gemini-helium-low --mode accept-edits --print-timeout 10m </dev/null`.
- **Free pool rows:** one at a time, never two at once. They send code to third parties, so they are allowed only for files in
  gentlemans-stack, which is public. Never for SquadCred, mqtizer or any other repo. Copy the row's files before the first attempt.
  Test each result; on failure restore the copies and retry with the error output. After 4 attempts or about 5 minutes in total,
  run the row on `claude-agent/haiku`.
- **"Ask first"** lines hold questions for the user. Ask them when the phase starts. Each has a proposed answer.
- **Later phases:** Phases 9 to 20 are written from what the code looks like on 2026-12-29, sign-in on
  2026-12-31. Each has a "Re-check at the start" line.
- Phase 19 can run any time after Phase 8, beside the others.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Project rules:** [AGENTS.md](../AGENTS.md) applies in full. Factory functions, no classes; sorted object keys; tabs and 132
  columns; dependencies added with pnpm, never by hand; the core never imports a cloud.
- **Checks after each task:** `pnpm nx affected -t typecheck,test`, and `node scripts/checks/docs-lint.mjs` after a docs change.
  **Before a phase is done:** `pnpm verify`, `pnpm test:scripts` and `pnpm check:mutations`. Changed sign-in or `scripts/project`
  code also needs the project checks (`scripts/checks/check-identity.mjs` until Phase 3 adds its successor).
- **Never lower a coverage minimum.** Fix a failure with a test.
- **Docs change with the code they describe**, by the table in AGENTS.md. Plain, short, factual English.
- **Published for good:** an npm version cannot be replaced, and a new package name stays taken. Rehearse first, every time.
- **A new package** needs a first publish by hand (`scripts/release/first-publish.mjs`), in a real terminal, by the user. Its
  trusted publisher expires after 2 days without a publish, so tag soon after.
- **SquadCred:** never commit. Leave changes in the working tree. It had 25 changed files on 2026-12-29: do not touch them.
- **SquadCred and mqtizer are references, not sources:** read how they solve a problem, then write it for the stack. Copy no
  product code. Do not open mqtizer's Firebase admin key file, and never print or copy a secret.
- **Skills in agentry-labs** change only through the `skill-architect` skill.
- **Ids** in the user's own projects start with `com.sanyamarya`. The stack's example app is `com.sanyamarya.gentlemansstack`; a new project gets its own.
- **Library facts:** check current docs with Context7 before using a new library or an option you have not seen in this repo.
- **Tests never touch real data:** domain tests use `mongodb-memory-server`, Firebase tests use the Auth emulator.

## Phase 0: Prove a web project works on packages alone

**Value:** We know, before rewriting the init tool, that a project with none of the shared source builds and runs, and what breaks.
**Done when:** A project in a temporary folder has no `libs/`, `connectors/`, `platforms/`, or workspace and audit packages as
source. It installs them from the local registry, passes typecheck, tests and build, and its web app signs a person up and creates
a workspace. Every breakage found is listed in "Decisions log".

| Done | Task | Model |
|---|---|---|
| [x] | Show the user the uncommitted files (`docs/backlog.md`, `docs/capture-tool-plan.md`, `docs/starter-master-list.md`, this plan, `apps/docs/public/badges/`). With a yes, create `feat/starter` from `main` and commit them there. | claude-agent/sonnet |
| [x] | [batch A] Make the two models publishable, copying the pattern of `models/app-error-model`: `project.json` with the `publish:npm` tag and the `build` and `pack-smoke` targets, `private: false`, a description, a first changelog entry, and an Install section in the README. Move the project name from the `nx` field of `package.json` into `project.json`. Files: `models/workspace-model/package.json`, `models/workspace-model/project.json` (new), `models/workspace-model/CHANGELOG.md` (new), `models/workspace-model/README.md`, `models/audit-model/package.json`, `models/audit-model/project.json` (new), `models/audit-model/CHANGELOG.md` (new), `models/audit-model/README.md` | claude-agent/haiku |
| [x] | [batch A] The same for the contract and the two domains, copying the pattern of `libs/idempotency`, including required and optional peers (`mongoose`, `@orpc/*`) as that package declares them. Files: `contracts/workspace-contracts/package.json`, `contracts/workspace-contracts/project.json` (new), `contracts/workspace-contracts/CHANGELOG.md` (new), `contracts/workspace-contracts/README.md`, `domains/workspace-domain/package.json`, `domains/workspace-domain/project.json` (new), `domains/workspace-domain/CHANGELOG.md` (new), `domains/workspace-domain/README.md`, `domains/audit-domain/package.json`, `domains/audit-domain/project.json` (new), `domains/audit-domain/CHANGELOG.md` (new), `domains/audit-domain/README.md` | claude-agent/haiku |
| [x] | Run `pack-smoke` for the five packages and fix what fails: exports, peers, or types that point at source. Check that no published type leaks a `todo-*` or private package. | claude-agent/sonnet |
| [x] | Publish every `publish:npm` package at a release-candidate version to the local registry, following the rehearsal steps in `docs/ci-cd.md`. Note each step that is wrong or missing and fix the doc. | claude-agent/sonnet |
| [x] | By hand, in a temporary folder outside the repo: run today's `init-project` for Better Auth, delete the folders of all published packages, change their `workspace:` ranges to the candidate version, and install from the local registry. Get typecheck, tests, builds, the Docker build of one service and a real sign-up working. Write each needed change in "Decisions log" (tsconfig references, `.fallowrc.json` zones, scripts, docs links, lockfile). This is throwaway: Phase 3 turns the list into code. | claude-agent/sonnet |

## Phase 1: Every release publishes every package

**Value:** All packages on npm are at the same version, so a project can upgrade them together with one number.
**Done when:** `node scripts/release/release-plan.mjs v1.5.0 --ref HEAD`, on a test commit bumped to 1.5.0, selects every
`publish:npm` package, also those without a changelog entry. `pnpm test:scripts` passes.

| Done | Task | Model |
|---|---|---|
| [x] | Change `scripts/release/release-plan.mjs`: select every publishable package that is at the tag's version and not yet on npm. Require only the root changelog entry. Remove the check for dependencies without an entry, which can no longer fail. Update its help, header comment and `release-plan.test.mjs`. Check that the patterns in `scripts/project/lib/publishing.mjs` still match. | claude-agent/sonnet |
| [x] | [batch A] Update the text that says a package needs an entry. Files: `docs/ci-cd.md`, `.github/workflows/release.yml`, `docs/scripts.md` | claude-agent/haiku |
| [x] | [batch A] In the Packaging section of the roadmap, delete the entry "Everything is at the same version" and, in CI follow-ups, the entry "Warn about a forgotten changelog entry". Then check that `scripts/project/lib/publishing.mjs` tolerates the missing text. Files: `docs/backlog.md` | freellmapi/auto:coder |
| [x] | In agentry-labs, use `skill-architect` to update `release-prep`: a package may be published with no entry of its own, and the root entry lists what changed. Leave it uncommitted and ask. | claude-agent/sonnet |

## Phase 2: Sign-in stays in the project, and starts safe

**Value:** A project that needs sign-in and workspaces copies them and owns them. One that does not leaves them out. A new copy refuses
to start with settings that weaken sign-in.

**Changed on 2026-12-29:** this phase was "Most of iam-service becomes a package". The user decided against an iam package: not every
project needs it (mqtizer has one service that does everything), and a project that needs it names and shapes it itself. So
`iam-service` and the workspace and audit packages are copied source. A sign-in fix reaches an existing project only by hand.

**Done when:** `iam-service` refuses the two Better Auth environment variables and the loose settings listed in its README, its specs
pin what 1.4.0 sessions need, and the five workspace and audit packages are not publishable.

| Done | Task | Model |
|---|---|---|
| [x] | Pin what a session made by 1.4.0 needs, in `services/iam-service/__tests__/*-compatibility.spec.ts`. | claude-agent/sonnet |
| [x] | Refuse, at start-up, `BETTER_AUTH_SECRETS`, `BETTER_AUTH_TRUSTED_ORIGINS`, inexact trusted origins, a cookie cache over 300 seconds, a session over 365 days and, in production, sign-up and deletion limits over 5 and 3. An unset `NODE_ENV` counts as production. | claude-agent/sonnet |
| [x] | Undo the publish setup of `workspace-model`, `workspace-contracts`, `workspace-domain`, `audit-model` and `audit-domain`. | claude-agent/sonnet |

## Phase 3: The init tool makes a web product on the packages

**Value:** One command gives a clean web project: a landing page and dashboard on one address, shared code from npm, no Flutter.
**Done when:** CI creates the web product with and without the todo example, from packages in a local registry. Each one installs,
passes `pnpm verify` and its tests, and builds. No file of a shared package and no Flutter reference is left in it. The one without
the example still has sign-in, workspaces, account and admin pages.

**Decided on 2026-12-29:** a project without `iam-service` is the same web app without sign-in and workspaces, and one service of its
own. Adding sign-in to that service, as mqtizer has it, is left to the project.

**Finding that adds work:** `--drop-example` today deletes every folder that starts with `todo-`, including the only web app and the
only Flutter app. A project without the example has no app at all.

| Done | Task | Model |
|---|---|---|
| [x] | Add `--product <web or app>` to `scripts/project/init-project.mjs`, with a prompt. `web` sets Better Auth. `app` stops with "coming" until Phase 17. Keep `--identity firebase` working, but out of the help text, so the Firebase checks keep running until then. Remove `--skip-mobile` and its branches. | claude-agent/sonnet |
| [x] | [batch A] Write a pure function that takes a package manifest and the published package names, and returns the manifest with `workspace:` ranges of those names set to `catalog:` (the version goes in the pnpm catalog), with the other ranges and the key order kept. Files: `scripts/project/lib/package-ranges.mjs` (new), `scripts/project/lib/package-ranges.test.mjs` (new) | gemini-helium-low |
| [x] | [batch A] In the web app, make the landing page a starter: product name, a short pitch, sign-in and sign-up, and sections to fill in. Move the stack's own demo and claims out. English and German. Files: `apps/todo-ui/src/routes/index.tsx`, `apps/todo-ui/src/features/landing/rebrand-stage.tsx`, `apps/todo-ui/messages/en.json`, `apps/todo-ui/messages/de.json`, `apps/todo-ui/src/routes/app.spec.tsx`, `apps/todo-ui/e2e/accessibility.spec.ts` | claude-agent/sonnet |
| [x] | Add `scripts/project/lib/packages.mjs`: delete the folders of all published packages, apply the version ranges, and drop their tsconfig references, workspace globs, `.fallowrc.json` zones and docs links. Published names keep the `@gentlemans-stack/` scope while the project's own packages get the project's scope. Stop with a clear message when that version is not on the registry. | claude-agent/sonnet |
| [x] | Replace the scripts that `@gentlemans-stack/scripts` ships with calls to `stack-scripts`, as the generators do outside the stack. Decide per remaining script whether a project needs it, publish the ones it does (such as the IAM boundary check), and delete the rest. | claude-agent/sonnet |
| [x] | Web product: remove `apps/todo-mobile`, the Flutter outputs of the design tokens, the `flutter`, `changes` and `e2e-web` CI jobs, the Flutter skill, docs and launch entries, and Flutter from the requirements. Put the list in `scripts/project/lib/product.mjs`, where a missing path or text fails the run, as `identity.mjs` does. | claude-agent/sonnet |
| [x] | Make `--drop-example` keep the web app. Remove only the todo service, packages, routes, feature folder, messages, navigation entry and tests, and give the dashboard a neutral first page. | claude-agent/sonnet |
| [x] | Give a new project its own short README, AGENTS.md and docs from template files, instead of editing the stack's docs with patterns. Pages about how the stack works become links to the website. Delete the text edits this replaces. | claude-agent/sonnet |
| [x] | Add an option that names workspaces, such as `team` or `space` (default `workspace`), and renames them everywhere at creation: code, package and file names, routes, collections and UI text in both languages. The project is new, so no data moves. | claude-agent/sonnet |
| [x] | Add an option that leaves out sign-in and workspaces: `iam-service`, the workspace and audit packages, and their pages, as the "Ask first" answer says. | claude-agent/sonnet |
| [x] | Record the stack version, the product and all answers in `gentlemans-stack.config.json`, so Phase 4 can repeat the run. | claude-agent/haiku |
| [x] | Turn `scripts/checks/check-identity.mjs` into a check per product: start the local registry with throwaway settings, publish the packed packages, create the project, then install, verify, test, build and look for leftovers. Keep the Firebase run. Update `.github/workflows/identity.yml` and its path filters. | claude-agent/sonnet |
| [x] | Update the `init-project` parts of `docs/generators.md`, `docs/identity.md` and `README.md`, and rebuild `docs/scripts.md` with `pnpm docs:scripts`. | claude-agent/haiku |

## Phase 4: A project can take later changes to its copied files

**Value:** A project can take later stack changes to its copied files without losing its own edits. The design system, the email
templates and `iam-service` are copied once and then belong to the project: they are not updated unless the user asks.
**Done when:** A test project with local edits takes a second version's changes. A normal run updates config and workflows and
leaves the three owned parts byte for byte as they were, with a warning that names what was left out. Choosing one of them shows
its changes and asks twice before writing. Answering no at either question writes nothing to it. Running on uncommitted work stops
before writing.

**The rules for the owned parts:**

- A normal run leaves them out. It warns that the stack changed them, says which changes are security fixes, and says that leaving
  them out keeps those fixes away.
- The user is asked, for each part, whether to update it or leave it. Leaving it is the default.
- For a chosen part, the command shows every file it would change, with the diff, and then asks to confirm.
- A second confirmation follows: the user types the part's name.
- `--yes`, a run without a terminal and an agent cannot answer these. They leave the parts out and print the warning.

**How (proposed):** the command makes the project twice in temporary folders, once from the version it started on and once from the new
one, with the recorded answers. The difference between the two is merged into the project, file by file, with `git merge-file`.

| Done | Task | Model |
|---|---|---|
| [x] | Make `init-project` repeatable: the same version and answers give the same files, without installing. Add a mode that only writes files and a test that runs it twice. | claude-agent/sonnet |
| [x] | Write a pure function that takes three file lists with hashes (old copy, new copy, project) and sorts each path into unchanged, update, merge, add, delete, or deleted here but changed there. Files the project removed stay removed. Files: `scripts/project/lib/copied-files.mjs` (new), `scripts/project/lib/copied-files.test.mjs` (new) | gemini-helium-low |
| [x] | Build the command in `scripts/project/` and ship it through `tools/stack-scripts`. It reads the recorded versions, downloads both tags, shows the changes, asks to confirm, merges, and records the new version. It supports `--dry-run`, needs a clean git tree, never commits, and leaves skills to the existing `stack-scripts skills` command. | claude-agent/sonnet |
| [x] | Leave the design system, the email templates and `iam-service` out by default, and add the warning, the question for each part, the diff and the two confirmations as the rules above say. Record the version per part, so a part taken later merges from the version it was last updated to. | claude-agent/sonnet |
| [x] | Test that no flag, piped input or missing terminal updates an owned part, that a no at either question writes nothing, and that a part skipped once merges correctly later. | claude-agent/sonnet |
| [x] | Test it end to end with two fixture versions, including the conflict, the deleted file, the renamed app folder and a project that dropped the example. | claude-agent/sonnet |
| [x] | Add a "Copied files" section to the release changelog rule in `docs/ci-cd.md`: each release names the copied files it changed, with security fixes first. | claude-agent/haiku |

## Phase 5: Edits are safe on the server

**Value:** Two people cannot silently overwrite each other, and a repeated request is applied once. The first projects of the web beta
start with it, so none of them has to merge it into its copied contracts later.
**Done when:** An update sent with an old version is refused with a clear error, and the web app shows it. A repeated create or update
with the same key gives the first answer. A service made by the generators has both without hand-written code.

| Done | Task | Model |
|---|---|---|
| [x] | Write the write protocol into this plan, under a new heading "The write protocol". Decide: the record's version field and who raises it; how old records without one behave; which procedures require the version (proposed: update yes, delete optional); the error code and cause for an old version; the idempotency key per write; how long keys are kept (proposed: 30 days, in MongoDB, in the same transaction as the write); and what a client does with a create it already tried when that time is over. | claude-agent/opus |
| [x] | Add the shared pieces in "Changes to published packages" to `models/app-error-model`, `connectors/mongodb-connector` and `libs/idempotency` (`libs/contract-kit` needs none), with tests on a replica set: two parallel updates let exactly one through, also on a record without a version, and two transactions that hold the same key apply one write. | claude-agent/sonnet |
| [x] | Apply it to workspaces: model, contract (`create` and `update`), repository and handlers. `services/iam-service` has no idempotency today: add the middleware as the last step of both chains in `implementers.ts`, the MongoDB store and the keeping time setting. | claude-agent/sonnet |
| [x] | Apply it to todos, and add the missing `todo.update` procedure (title and done). Switch `services/todo-service` to the MongoDB idempotency store with `runInTransaction`, remove `onStoreFailure: "open"`, and make the keeping time a setting. Do the same in the templates in `scripts/project/templates/no-sign-in/example`, which have no idempotency today, and stop `scripts/project/lib/sign-in.mjs` from removing the package. | claude-agent/sonnet |
| [x] | Make the `contract`, `domain` and `deployable-service` generators write a working example with create, get and update, as "Generated services" says. Today they write a contract with only `get`, an empty repository and an empty router, so this is new code, not an edit. Cover it in their specs and in `tools/nx-plugin/outside-smoke.mjs`. | claude-agent/sonnet |
| [x] | In the web app, send the version and a key when a workspace is renamed (the only edit it has), and a key when one is created; `iam-orpc.ts` cannot send a key yet. On a refusal, follow "What a client does". English and German, with a spec. | claude-agent/sonnet |
| [x] | Update `docs/adding-an-endpoint.md`, `docs/errors.md`, `docs/request-lifecycle.md`, `docs/correctness.md`, `docs/generators.md`, the package READMEs and the `api-endpoints` skill. Remove the finished entries from the roadmap. | claude-agent/haiku |

### The write protocol

Every service, generator, web page and phone follows these rules. "Record" means one stored document, such as a todo.

**What exists and what is missing**

| Part | Today | Missing |
|---|---|---|
| Replay of a repeated request | `libs/idempotency/src/lib/idempotency.middleware.ts:59`, chosen by `idempotent` in the contract meta | Only `todo.create` uses it (`contracts/todo-contracts/src/todo.contract.ts:62`) |
| Keys in MongoDB, saved with the write | `libs/idempotency/src/lib/mongo-idempotency-store.ts:26` and `connectors/mongodb-connector/src/transaction.ts:15` | No service uses them. `todo-service` keeps keys in Redis for 24 hours and runs unprotected when Redis is down (`create-app.ts:82`, `main.ts:85`) |
| Error for a clash | `RESOURCE_CONFLICT`, 409, with an open `cause` (`models/app-error-model/src/app-error-model.ts:104`) | A cause for an old version |
| Version | Nothing. The last write wins (`workspace.repository.ts:147`, `todo.repository.ts:30`) | All of it. Mongoose's own `__v` does not count these updates, so it is not used |

**The version**

1. The field is `version`, a whole number from 0. It is in the model, in every answer that holds the record, and in the stored document.
   Models write `version: z.number().int().min(0)`; contracts reuse it as `<record>Schema.shape.version`.
2. The Mongoose schema has `version: { default: 0, required: true, type: Number }`. A new record starts at 0.
3. An old record without the field reads as 0, through that default. A filter for 0 must also match a missing field:
   `{ version: { $in: [0, null] } }`. Never read a missing version as 1: `$inc` also makes a missing field 1, so an old edit would pass.
4. Only the repository raises it, with `$inc: { version: 1 }` in the same `findOneAndUpdate` that filters on the expected version.
   Never read, compare and then write. A client never sets it.
5. When nothing matched, the repository reads the record by id in the same session. Missing gives `RESOURCE_NOT_FOUND`; found gives
   `RESOURCE_CONFLICT` with cause `version_outdated` and the record's name as `resource`. Any difference is refused, also a higher
   number, which can happen after a restored backup. The error does not carry the record: the client reads it again, with the usual
   permission checks.
6. The version counts changes to the fields that `update` can edit. Member and owner changes do not raise a workspace's version, so a
   rename is not refused because someone joined; they keep their own checks (`keepsAnOwner`). So an equal version does not prove
   that the members are equal.

**Which procedure does what**

| Procedure | Version | Key (`idempotent: true`) |
|---|---|---|
| `create` | Not sent. The answer has 0 | Yes |
| `update` | Required in the input, next to the id | Yes |
| `todo.complete` | Not sent. Raises it only when `done` changes | No, repeating it is harmless |
| `delete` | Optional. When sent, it is part of the delete's filter | No |
| Members, owner, invitations | Not sent, not raised | No. The answer of `createInvitation` holds the token, which must never be stored |

`todo.update` is `PATCH /{id}` with `workspaceId`, `version` and at least one of `title` and `done`. It uses the intent `todo:update`,
which exists. Contracts of `update` add `resourceConflictContractError`; `workspaces.create` needs it too, for the refusals of a key.

**The key**

1. The client sends the header `Idempotency-Key`, a random UUID, one per change the person makes. Every retry of that change sends the
   same key and the same input. A changed input gets a new key.
2. The header stays optional, so scripts can call the API. The stack's own clients always send it on `create` and `update`.
3. Keys and answers live in the collection `idempotency_keys`, shared by all services of the project, for 30 days. The settings are
   `TODO_SERVICE_IDEMPOTENCY_TTL_MS` and `IAM_SERVICE_IDEMPOTENCY_TTL_MS`. A service refuses to start with less than 30 days, because
   phones rely on it.
4. The service passes `runInTransaction` and leaves `onStoreFailure` at `closed`. Handlers pass `context.dbSession` to every read and
   write of the repository, and do nothing else that cannot be repeated, such as sending a mail. The middleware is the last one, so
   a replay has passed sign-in and permission checks.
5. A refused or failed call frees its key, so a retry is judged again. A replay of an audited procedure writes a second audit row.
6. The owner of a key is the signed-in user's id. A project without sign-in uses the fixed owner `anonymous`.
7. Saved answers hold personal data. Deleting an account calls `deleteSubject(userId)` (Phase 14).

**What a client does**

| Answer | Action |
|---|---|
| None, 5xx or 429 | Retry later, same key |
| Cause `request_in_progress` | Retry later, same key |
| Cause `version_outdated` | Never retry by itself. Read the record again and tell the person that someone else changed it |
| Cause `idempotency_key_reused` or `idempotency_key_invalid` | Stop and report: a bug in the client |
| A repeated `delete` gets `RESOURCE_NOT_FOUND`, or `not_a_member` for a workspace | It is done |

- The version sent is the one from the read that filled the form, kept beside the typed text. Taking the newest version from the cache
  when the person saves would overwrite the other change without a word.
- After `version_outdated`, the form keeps the typed text, shows the saved value and takes the new version. Saving again is then the
  person's choice.
- After a successful `create` or `update`, the client reads the record again. A replay is the first answer, so it can be older than the
  record, and it is not checked against today's contract.
- **After 30 days:** a client stores the time it first sent each change. 29 days after it, a `create` without an answer is not sent
  again by itself. The client reloads the list and asks the person: send as new, with a new key, or discard. A `create` that was
  never sent has no limit. An `update` or `delete` has none either: the version, or the missing record, stops a second run.

**MongoDB**

- Transactions need a replica set. A standalone database refuses a call with a key and writes nothing
  (`connectors/mongodb-connector/src/transaction.spec.ts:69`); calls without a key still work.
- Local development has one: `LOCAL_INFRA/docker-compose.yml:16` starts a replica set of one member, also in generated projects.
- Tests that send a key or pass a session use `MongoMemoryReplSet`, as `workspace.repository.spec.ts` does. `todo.repository.spec.ts`
  and the `domain` generator use the standalone `MongoMemoryServer` and must change.

**Changes to published packages**

| Package | Change | Breaking |
|---|---|---|
| `app-error-model` | Add `version_outdated` to the conflict causes | No. `cause` is an open string in the contract |
| `mongodb-connector` | New entry `/record-version` with `matchVersion(version)`: `{}` for `undefined`, rule 3 for 0, else `{ version }` | No |
| `idempotency` | In the MongoDB store, `save` with a session replaces only a pending claim (`done: false`), without `upsert`, and throws when there is none. This closes a gap: a call that runs over 60 seconds loses its claim, and a retry could then apply the write twice | Only for code that calls `save` with a session and no claim. Name it in the changelog |
| `nx-plugin` | New output of three generators | No. Existing files are not touched |
| `contract-kit` | None. `resourceConflictContractError` exists | No |

The required `version` breaks callers of `workspaces.update`, which is copied source. It must be in the first release that generated
projects start from (Phase 8). `stack-scripts update` leaves `iam-service` out by default but updates the workspace packages, so making
this change later would leave a project that does not compile.

**Generated services**

- The generated contract has `create`, `get` and `update` for a record with `id`, `name`, `ownerId` and `version`. The generated
  repository has the matching methods and filters every one by `ownerId`, so nobody reaches another person's records.
- Both files carry the comment `Generated example`. `deployable-service` writes the handlers when a contract and a domain of the same
  name both still carry it. Otherwise it writes no handlers, because it cannot know the procedures, and its README says what to add.
- With `--database=mongodb` the service always has the MongoDB store, `runInTransaction` and the keeping time setting. With
  `--database=none` it has neither version nor keys.

## Phase 6: Ready for production

**Value:** A web product can be deployed, change its data safely, be restored from a backup, and invite people by mail.
**Done when:** A migration runs once when two processes start it together, and continues after a crash. A backup restored into an empty
database gives the same records. An invitation arrives in Mailpit and opens the right page. A dry run of the deploy prints a complete
command for both services and the web app.

**Answered:** there is no real Google Cloud deploy. Deploy work is checked by dry run only, and the website says so (Phase 7).

| Done | Task | Model |
|---|---|---|
| [x] | Build the migration runner in `connectors/mongodb-connector`. Check first with Context7 whether `migrate-mongo` fits (ESM, TypeScript, several services on one database) and log the choice; proposed is a small own runner. It takes an ordered list, holds a lock that expires, records each finished step, continues after a crash, has a dry run, and runs as its own deploy step, never at service start. | claude-agent/opus |
| [x] | Add a `migrate` target to both services and to the `deployable-service` generator. The first real migration sets `version` to 0 on workspaces and todos that have none. The code keeps accepting a missing version. | claude-agent/sonnet |
| [x] | Write `docs/backups.md`: how to back up, restore and rehearse a restore, with MongoDB's own tools. Run every command against the local database first, and include the replica set that Better Auth needs. | claude-agent/sonnet |
| [x] | Send workspace invitations by mail. Add a template to `apps/email-templates`, an invitation mail in `services/iam-service` that uses the existing queue, and the content in the service's `mails.ts`. The link to copy stays. The token never appears in a log. | claude-agent/sonnet |
| [x] | Add `services/iam-service/cloud-run.config.sh`, following the one in `services/todo-service`, with secrets by name only. Run migrations before the new version takes traffic. This reverses the "Not planned" entry in the roadmap. | claude-agent/sonnet |
| [x] | Add the same for the web app, which has a Dockerfile and no deploy config. State the cookie domain and origins the three addresses need, and add all three to `deploy-cloud-run.yml` and the init tool's edits. | claude-agent/sonnet |
| [x] | Close the first open item of the IAM review: a guide and a script for separate MongoDB users, so only iam-service can read the sign-in database (`IAM_SERVICE_AUTH_DATABASE_NAME`). Test it against the local database with the restricted user. | claude-agent/sonnet |
| [x] | List the second item, a banned person's browser session that can last up to 300 seconds, as a known limit in `docs/identity.md`, with the setting that shortens it. Remove finished items from the roadmap. | claude-agent/haiku |

## Phase 7: Homepage, docs, skill and prompt for the web beta

**Value:** A visitor or their agent can choose the web product, copy one command or prompt, and find out what is missing.
**Done when:** The local docs site builds with its links checked, offers the web product as a beta and marks the app product "coming".
The copied command matches what `init-project` accepts (a spec compares them). An agent given only the prompt creates a project.

**Ask first:**

- Where should the public skill live? Proposed: `skills/gentlemans-stack/` in this repo, so it changes with the tool it runs.
- May `pnpm eval:skills` run for the changed skills? It costs plan usage.

| Done | Task | Model |
|---|---|---|
| [x] | Update `apps/docs/src/lib/quick-start.ts`, its spec and the quick-start component: two products, with app disabled and marked "coming"; the command passes `--product web` and downloads a fixed release tag, because `main` can be ahead of npm. Read the version from the root `package.json` at build time. | claude-agent/sonnet |
| [x] | [batch A] Replace "not published yet" in the package row with a line that says the shared code is on npm. Files: `apps/docs/src/routes/index.tsx` | freellmapi/auto:coder |
| [x] | [batch A] Write three pages from the template: choosing a product, using the packages in an existing project, and upgrading (packages, copied files, migrations). Register them. Files: `docs/choosing-a-product.md` (new), `docs/using-the-packages.md` (new), `docs/upgrading.md` (new), `docs/meta.json`, `docs/README.md`, `apps/docs/site-pages.json` | claude-agent/haiku |
| [x] | [batch A] Update the pages that describe `sync-from-stack` or downloading the source, including "Not a published package yet" in the README. Files: `README.md`, `docs/ci-cd.md`, `docs/brand.md`, `docs/stack-tooling.md` | claude-agent/haiku |
| [x] | State what is missing, on the homepage and in `docs/overview.md`: billing, notifications, file upload, and admin screens for the app product. Say there too that the Cloud Run deploy was checked by dry run only, never on a real project. | claude-agent/haiku |
| [x] | Show both badges with copyable Markdown on the "using the packages" page: `powered-by` for a project built on the stack, `uses-tools` for one that uses some packages. New projects get `powered-by` in their README. | claude-agent/haiku |
| [x] | With `skill-architect`, write the public skill in `skills/gentlemans-stack/`: the agent's guide to the whole stack. It starts a project from the user's requirements, finds the right documentation page for a task (it points to the docs, it does not copy them), and implements with the generators, packages and rules, including adding packages to an existing project. It works in Claude Code, OpenCode and others, and installs nothing without asking. Check how each harness installs a skill from a repo before naming a command. | claude-agent/sonnet |
| [x] | Add a short prompt to the homepage with a copy button, as a second way to start beside the command builder. It tells the agent to get the skill and set up a project from what the user describes, and gives the address of the skill's text, so it works when the skill is not installed. | claude-agent/sonnet |
| [x] | Add trigger cases for the public skill in `.claude/evals/triggers`. With a yes, run its evals and try it once in Claude Code and once in OpenCode. | claude-agent/sonnet |

## Phase 8: Release the web beta

**Value:** Anyone can start a web product from the public website and npm.
**Done when:** On a clean machine folder, the homepage's command makes a project from public npm that installs, passes `pnpm verify` and
runs. Every publishable package shows the same version on npm.

**Cannot be undone:** the npm publishes and the new package names. **Risk:** the merge deploys the homepage before the packages are out.
Do the publish steps in one sitting, and revert the homepage change if the release fails.

**Ask first:** Which small product should be built as the trial? Proposed: one the user will keep, with one own entity.

| Done | Task | Model |
|---|---|---|
| [x] | Rehearse the whole release against the local registry, including creating a project from it. | claude-agent/sonnet |
| [x] | Build the trial product outside the repo with the init tool and the generators: one own entity from model to screen, one invitation, one migration, and a dry run of the deploy. Fix what goes wrong in the stack, with a test, and repeat from the start. | claude-agent/sonnet |
| [ ] | Set the version with `pnpm bump minor`, draft the changelogs with `release-prep`, and run the release plan with `--ref HEAD`. Mark this plan's finished phases in `docs/backlog.md`. | claude-agent/sonnet |
| [ ] | With a yes for each: push, open the pull request with the output of `pnpm review:focus`, and merge when all required checks pass. | claude-agent/sonnet |
| [ ] | With a yes, tag the merged commit and push the tag. There is no new package name, so no first publish. | claude-agent/sonnet |
| [ ] | Check the result from public npm with the homepage's exact command, wait out npm's delay in showing new versions, and recreate `feat/starter` from `main`. | claude-agent/sonnet |

## Phase 9: Prove sign-in on every platform we promise

**Value:** We know which Firebase sign-in works on Android, iOS, macOS and web, before building on it.
**Done when:** The starter app has a macOS target. A table in `apps/todo-mobile/README.md` has a row per provider (email, Google, Apple)
and a column for a Mac, a real Android phone, an iPhone, and the web build in Chrome, Safari and Firefox. Each cell says works, fails
with the reason, or not offered. Apple on Android is "not offered". If macOS or a provider fails, the user decides whether to drop it before Phase 10.

This is the only Flutter work before the sync engine, because a failure here changes what the app product can promise.

The app product ships with Firebase sign-in only. Better Auth in the app is in [backlog.md](backlog.md). The two ticked rows are its
server side, released in 1.5.0 and never tried with a real provider.

**Re-check at the start:** Flutter and plugin versions, and what `firebase_auth`, `google_sign_in` and `sign_in_with_apple` support on
macOS (Context7). Apple's rule on which other sign-ins an iOS app may offer.
**Ask first:** The user needs: a Firebase project with email, Google and Apple enabled; an Apple developer team, with a Services ID
and a key for Apple on the web; an Android phone and an iPhone; and a hosted domain for the browser test.

| Done | Task | Model |
|---|---|---|
| [x] | Build the browser handoff in `services/iam-service/src/lib/sign-in/better-auth/`, off unless return addresses are set, so the web product does not change. Rate-limit it, keep codes out of logs, and test with a local stand-in provider: used twice, expired, wrong secret, unlisted return address, cancelled. | claude-agent/opus |
| [x] | Add Google and Apple to the same folder: a list of client ids each, Apple's client secret made from its key at run time (Apple accepts one for six months at most), and a spec per linking rule. A provider without settings stays off. | claude-agent/sonnet |
| [x] | Add the macOS target to `apps/todo-mobile` with the network and keychain permissions sign-in needs, the brand icons and a `build-macos` target. Compare with what the generator writes for `--platforms=macos`. | claude-agent/sonnet |
| [x] | Add a `firebase-setup` script: it registers the apps, adds the Android debug SHA-1, turns on email and Google sign-in, and prints what stays manual. Real Firebase files stay out of this public repository; projects made from the stack can commit theirs. The app id is `com.sanyamarya.gentlemansstack`, and no new project inherits it. | claude-agent/opus |
| [x] | Get the starter app ready for a real Firebase project on iPhone, Mac and Android: the Google URL scheme, the Apple capability, and a local Firebase run of the app and iam-service while Better Auth stays the committed default. The Android app has no Apple button. Confirmed by the user on 2026-12-31: Google and Apple work on a real iPhone and on the web in Chrome. | claude-agent/opus |
| [ ] | Make Firebase email, Google and Apple sign-in work on macOS, first with the Auth emulator, then with the real project. Hide a method where it cannot work. | claude-agent/sonnet |
| [ ] | Prepare a short test script for the user: Android phone (email and Google), Apple's name on first sign-in, Safari and Firefox. Record the results in the README table and fix what fails. Firebase popups open before anything is awaited, as an earlier learning says. | claude-agent/sonnet |

## Phase 10: The starter app gets its new base

**Value:** The starter app uses the same libraries as the two real apps, in English and German, with phone and desktop layouts.
**Done when:** Everything the app did before still works with Firebase sign-in. `flutter analyze` and the tests pass. Switching the
language changes every text. A wide window shows a sidebar and a narrow one a bottom bar. A generated app has the same base.

**Re-check at the start:** the versions of `flutter_riverpod`, `hive_ce`, `retrofit` and `easy_localization` in SquadCred and mqtizer,
and which generated code each one needs.

| Done | Task | Model |
|---|---|---|
| [x] | Move state to `flutter_riverpod`: the sign-in controller, router refresh, workspaces and todos. The sign-in method files stay swappable by one line (`better_auth.dart` only has to keep compiling), and the sign-in page shows the buttons the method offers. | claude-agent/sonnet |
| [x] | Generate the API clients with `retrofit` through `swagger_parser`, add a `codegen` target, and fail CI on stale generated code. | claude-agent/sonnet |
| [x] | Add `easy_localization` with English and German, a language setting, and a test that both files have the same keys. | claude-agent/sonnet |
| [x] | Move the existing screens' texts into the English and German files. | claude-agent/haiku |
| [x] | Build the layout shell: sidebar on wide windows, bottom bar on narrow ones, one page frame. Take the approach of mqtizer's `lib/core/layouts`, themed from the design tokens. | claude-agent/sonnet |
| [x] | Make the `mobile-app` generator write the same base. Add a spec that renders each shared template and compares it with the file in `apps/todo-mobile`, so the two cannot drift. | claude-agent/sonnet |
| [x] | Update `docs/adding-a-mobile-app.md`, `docs/flutter-targets.md`, `docs/stack-frontend.md` and the app's README and `CLAUDE.md`. | claude-agent/haiku |

## Phase 11: The sync engine

**Value:** The app has an engine that shows saved data at once, accepts changes offline, and sends them safely later.
**Done when:** The specification's test list passes. In a run against the real todo-service, changes made with the network off arrive
once after it returns, also when the app was closed or the first answer was lost. An edit on an old version is refused and reported.

**Risk:** Lost or doubled changes. Tests come from the specification, not from the code.

**Decided by the user:** the app can be used without signing in, and the developer chooses that when making a project. See "Use
without signing in" below. The screens come in Phase 12 and the question in `init-project` in Phase 17.

| Done | Task | Model |
|---|---|---|
| [x] | Write the engine's specification into this plan, under a new heading "The sync engine". Read all of the `flutter-sync-engine` skill, SquadCred's outbox and `sync_controller.dart`, and mqtizer's repository. Cover: states and their changes; order of parents and children; key per write, kept across retries; version sent and refused; which failures retry, refuse or pause; the limit from "The write protocol"; account change and guest data; app closed at each step; what the user sees; when an app needs an outbox and how it sits beside the engine; and the test list. | claude-agent/opus |
| [x] | [batch A] Let browsers send `idempotency-key` to the services from an allowed origin, and read `Retry-After`. Files: `libs/server-setup/src/lib/service-server.ts` and its spec. A published package: name it in its changelog. | claude-agent/sonnet |
| [x] | [batch A] Keep the person signed in without a network (A5), and check the session with iam-service before a 401 signs them out (F3). Files: `auth_controller.dart`, `auth_interceptor.dart` and `token_store.dart` in `apps/todo-mobile/lib/core/auth/`, and their tests | claude-agent/sonnet |
| [x] | [batch A] Build the local store: boxes, the state on each record, the owner's id, and a wipe that includes waiting deletes (S1 to S8). Files: `apps/todo-mobile/pubspec.yaml`, `apps/todo-mobile/lib/core/sync/local_store.dart` (new), `apps/todo-mobile/lib/core/sync/sync_state.dart` (new), `apps/todo-mobile/test/sync/local_store_test.dart` (new) | claude-agent/sonnet |
| [x] | [batch A] Write the retry rules as pure functions: growing delay with a limit, and sorting an HTTP failure into retry, refused or paused, as the specification lists. Files: `apps/todo-mobile/lib/core/sync/retry_policy.dart` (new), `apps/todo-mobile/test/sync/retry_policy_test.dart` (new) | gemini-helium-low |
| [x] | Build loading and sending in the repository layer. Loading never overwrites a waiting change, and a failed request never empties the list. Sending passes the `Idempotency-Key` header and the version, and a late answer never marks a newer edit as sent. The engine knows records only through a small description per type (parent, fields, calls), with one for workspaces and one for todos. Add `/workspaces/{workspaceId}` to `swagger_parser.yaml` and run `codegen`. Files: `apps/todo-mobile/lib/core/sync/`, `apps/todo-mobile/lib/features/workspaces/` and `apps/todo-mobile/lib/features/todos/` (one new file each) | claude-agent/sonnet |
| [x] | Build the controller: send after a change, on reconnect, when the app reopens and by hand; one run at a time; drop results from an old session. It knows the signed-in user's id and nothing about Firebase or Better Auth. | claude-agent/sonnet |
| [x] | Add the account rules: wipe on a different account, keep data of an unknown owner, and stop with a question when guest data meets an account that has data. | claude-agent/sonnet |
| [x] | Write the remaining tests of the specification, with a fake server that can drop answers, and one run against the real todo-service with the Auth emulator. | claude-agent/sonnet |

### The sync engine

The engine keeps a copy of records on the phone, accepts changes at once, and sends them later by "The write protocol". "Row"
means one record in the phone's store. "Parent" is a workspace, "child" a todo. Rules have a letter and a number, so tests and
reviews can name them.

**What the server supports today**

| Need | Today | Covered by |
|---|---|---|
| Key and version | `create` and `update` of todos and workspaces take a key; `update` needs the version, `delete` may send it | Done in Phase 5 |
| Id of a new record | Only the server makes ids. The replayed answer to a repeated `create` holds the id, so ids made on the phone are not needed | S2 and K3 |
| Key from a browser | **Gap.** `libs/server-setup/src/lib/service-server.ts:99` does not allow the `idempotency-key` header from another origin, so the web build cannot send a `create` or `update` | New row in this phase |
| Reading one todo | **Gap.** There is no `todo.get`. After a refusal the engine loads the workspace's list again | L1. No server change |
| What changed since the last load | **Gap.** No such query, and no trace of deleted records. A load reads every page of a list | L1 and L2. A limit to name in `docs/sync-engine.md` |
| 401 | **Gap.** todo-service also answers 401 when it cannot reach iam-service (`libs/auth-iam/src/iam-session-auth-provider.ts:123`), and the app signs out on every 401 | F3, new row in this phase |
| Deleting a workspace | **Gap.** Its todos stay in the database, where nobody can reach them | Phase 14, with the purge |
| Many creates | 30 a minute per address, then 429 with `Retry-After` | F2. 100 offline todos take about 4 minutes |

**What the app lacks today:** starting without a network signs the person out (`auth_controller.dart:151`), so the engine would
have no user. The generated iam client has no call for one workspace, because `swagger_parser.yaml` includes only `/workspaces`.

**The store**

- **S1.** One Hive box per record type, one JSON text per row, plus a box `meta` with the owner. No Hive adapters: a row can then
  gain a field without generated code.
- **S2.** A row's `id` is made on the phone and never changes: a random UUID for a record made here, the server's id for a loaded
  one. The server's id is a separate field, `serverId`. Children name their parent by the phone's `id`. So an answer to a `create`
  changes one row, and no child or open page has to be moved to a new id.
- **S3.** A row holds:

| Field | Meaning |
|---|---|
| `saved` | The server's last known copy with its version. Empty for a record the server has not confirmed |
| `waiting` | The person's change: kind, changed fields, `baseVersion`, `key`, and `change`, a number that rises with each edit |
| `attempt` | A frozen copy of `waiting` as it was sent, with `firstSentAt`. Present while the answer is unknown |
| `refusal` | The cause and time, when the server refused it |
| `gone` | The server no longer lists this record for this person (L5, and a refused change of a deleted record) |

- **S4.** Screens show `saved` with the fields of `waiting` on top. They read only the store, never an answer.
- **S5.** Each step is one write of one row. After waiting for a request, the engine reads the row again before it changes it.
- **S6.** A row that cannot be read is skipped, kept and logged without its content. A box that cannot be opened is never deleted
  by itself: the app says so and offers to try again or to delete the saved data, naming that unsent changes are lost.
- **S7.** On the web the store lives in memory only, so a reload loses unsent changes. Two tabs would otherwise overwrite each
  other's rows, and a shared computer would keep the data.
- **S8.** Boxes are not encrypted. An app with sensitive records must encrypt them and accept that a lost key loses unsent
  changes.

**States**

| State | The person edits | The person deletes | The server accepts | The server refuses | Missing from a full load |
|---|---|---|---|---|---|
| Synced | Waiting update | Waiting delete | – | – | Row removed |
| Waiting create | Stays | Never sent: row removed. Sent: K5 | Synced | Refused | Kept |
| Waiting update | Stays | Waiting delete, same `baseVersion` | Synced | Refused | Kept; the server decides |
| Waiting delete | Not shown | Not shown | Row removed | Refused, shown again | Row removed |
| Refused | Waiting again, new key | Refused create: row removed. Else waiting delete | – | – | Kept, marked as gone |

- **T1.** An edit that ends equal to `saved` with no `attempt` makes the row synced. Nothing is sent.
- **T2.** Discarding a refused change removes a create, and shows `saved` for the others. A record that is gone is removed.
- **T3.** `baseVersion` is the version the form was filled from. Later loads update `saved`, never `baseVersion`.

**Sending**

- **K1.** The key is made with the change and saved in the same write. An edit before the first send replaces input and key.
- **K2.** `attempt` is saved before the request leaves. Every retry sends exactly that input, version and key.
- **K3.** On success `saved` becomes the answer and `attempt` is cleared. `waiting` is cleared only if its `change` is the one
  sent.
- **K4.** An edit made while an answer is unknown stays in `waiting`. The old attempt is settled first. The edit then goes out as
  an update with a new key and the version from that answer. Sending it earlier would make the person clash with their own change.
- **K5.** A delete made while an answer is unknown also waits for it, because only the answer holds the id or the new version. If
  a create was refused, the row is removed and nothing is sent.
- **K6.** An update sends only the changed fields. Done and not done go through `todo.update`, never `todo.complete`, so a todo
  has one kind of change. A delete sends its version, because it can be days old.
- **K6a.** A `create` takes only the title or the name. A field set before the create was sent, such as done, follows as an
  update with a new key and the version from the answer.
- **K7.** A `create` first sent 29 or more days ago without an answer is not sent again. It becomes refused with the cause
  `create_expired`. The same applies when the phone's clock is over an hour before `firstSentAt`. After a load, the person chooses
  "send as new", with a new key, or "discard". A create that was never sent has no limit.
- **K8.** After `version_outdated` the engine loads the list. If `saved` already equals the change, the row is synced: the earlier
  send had arrived. Otherwise it stays refused until the person decides. "Edit again" needs that load, and takes its version as
  `baseVersion`.

**Order in a run**

- **O1.** Create and update parents, then children, then delete children, then parents. Inside a step, the oldest change goes
  first.
- **O2.** A child is not sent while its parent has no `serverId`. If the parent's create is refused, the child waits with it, and
  is discarded only together with it, after the person agreed to the number of children.
- **O3.** Deleting a parent hides its children and holds their changes back, after a question that names how many are unsent. When
  the server accepts the delete, the children's rows are removed. When it refuses, they come back with their changes.
- **O4.** One run at a time: send, then load. A change made during a run starts another one after it.

**Loading**

- **L1.** A run loads the workspaces, the todos of the open workspace, and any list with a change refused for its version. It asks
  for pages of 100 until there is no `nextCursor`.
- **L2.** Rows are removed only after every page arrived. A failed load changes nothing and never empties a list.
- **L3.** A load writes `saved` only. It never touches `waiting`, `attempt` or `refusal`.
- **L4.** While a create in a list has an unanswered attempt, records the phone does not know are held back from that list: one of
  them may be that create. `create_expired` ends this.
- **L5.** When a workspace is missing from a complete load, its synced todos go too. Todos with waiting changes become refused
  with `not_a_member`, and stay listed under the workspace's name until the person discards them.

**Failures**

An answer counts as the service's only if its body has the error model's `code`. The names below are its `data.cause`; the
`code` beside it is the general one, such as `RESOURCE_CONFLICT` or `USER_UNAUTHORIZED`. A 4xx without one, such as from a proxy or a
wrong address, is a retry. This also stops a stray 404 from passing as a finished delete.

| Answer | Group | What happens |
|---|---|---|
| None, a timeout, 502, 503, 504, a 4xx other than 401 without `code` | Retry | The run stops |
| 408, 429 | Retry | The run stops, for at least `Retry-After` |
| 500, or a success whose body cannot be read | Retry | This row and its children wait, others go on. After three in a run, it stops |
| 409 `request_in_progress` | Retry | This row waits, others go on |
| 401 | Pause | F3 |
| 404 on a delete, or `not_a_member` on deleting a workspace | Done | Row removed |
| 409 `version_outdated` | Refused | K8 |
| 409 `idempotency_key_reused` or `idempotency_key_invalid` | Refused | Also logged as an error: a bug in the app |
| Any other 4xx with `code` | Refused | The cause is kept for the message. Never sent again by itself |

- **F1.** The wait grows from 15 seconds, doubling to 5 minutes, plus up to 20 % at random. A run that sends something resets it.
- **F2.** Coming back online, reopening the app and "Sync now" skip the wait, but never `Retry-After`.
- **F3.** On a 401 the run pauses and the app asks iam-service for the session. No session: the person is signed out, and all rows
  stay. A valid session, or no answer: the person stays signed in and the run is retried.
- **F4.** Nothing is sent while the app is closed or in the background. Being online is only a reason to try, never proof of a
  connection.

**Accounts**

The owner in `meta` is the id of the iam-service user, never Firebase's. It is saved before the first row.

| Owner in the store | Signed-in user | What happens |
|---|---|---|
| Same | Same | Go on |
| Another user | Any | No unsent changes: wipe. Else ask first, showing only their number: delete them, or sign out again |
| `guest`, or unknown with creates | Has no workspaces | Set the owner, then send |
| `guest`, or unknown with creates | Has workspaces | Stop and ask: add to the account, or delete. Signing out leaves the guest's data as it was |
| Unknown, no creates | Any | Keep the rows, set the owner, then load |

- **A1.** A wipe first notes in `meta` that it started, then removes every row, waiting deletes included, then the owner and the
  note. A start that finds the note finishes the wipe before anything else. Nothing of one account is ever sent for another.
- **A2.** While a question is open, nothing is sent and nothing loaded is stored. The question comes from the store's state, so it
  returns after a restart. "Add" is one write, the new owner, made before anything is sent. "Delete" wipes first and sets the
  owner after.
- **A3.** Signing out by hand wipes the store. With unsent changes the app first names their number and offers to send them, to
  sign out and lose them, or to cancel. An ended session (F3) wipes nothing, and shows nothing until someone signs in.
- **A4.** Every run belongs to a session number that rises on sign-in, sign-out and wipe. A late answer from an old session is
  dropped. If its row still exists, the same key brings the answer again.
- **A5.** Without a network the app starts with the user saved beside the token, and shows that user's rows.

**Use without signing in** (decided by the user on 2026-12-31)

- **G1.** The app can be used without an account. The developer chooses when making the project; one setting in `lib/core/config/`
  holds it.
- **G2.** `init-project` asks for the app product only: "Can people use the app without signing in (yes or no) [no]". The flag is
  `--allow-guests`. Without a terminal, or with `--yes`, sign-in is required. The answer is recorded like the others. The web
  product refuses the flag.
- **G3.** The example app in this repo has it on, so its tests cover the guest entry and the merge question.
- **G4.** With it on, the sign-in page has "Continue without an account", and settings has "Sign in". A guest creates workspaces
  and todos, all waiting creates that are never sent. Members and invitations ask for sign-in. On the web the entry says that a
  reload deletes the data (S7).
- **G5.** With it off, the sign-in page has no such button. The engine's guest rules stay and are tested, so guest data from an
  older version of the app still gets its question.
- **G6.** "Add to the account" adds the guest's workspaces beside the existing ones. Workspaces are not combined.

**The app is closed at any step**

| Closed after | At the next start |
|---|---|
| The change is saved, before `attempt` | Sent as a first send |
| `attempt` is saved, before the request left | The same request is sent; the server runs it once |
| The server stored it, before the answer arrived | The same request is sent; the server replays the answer |
| The answer arrived, before the row was written | As above |
| The row was written | Nothing to do |
| A parent was accepted, before its children | The children are sent with the parent's `serverId` |
| In the middle of a load | The rows written so far are correct; nothing was removed; the next load finishes |
| In the middle of a wipe | The note in `meta` is found and the wipe is finished (A1) |

Rows survive an ended app. After a power cut the last write can be missing, because the system had not put it on the disk yet.

**What the person sees**

- **P1.** A change shows at once. A small mark says "waiting" until the server has it. Waiting and retries never open a message.
- **P2.** The page frame shows one status: up to date with the time, sending, offline with the number waiting, or the number that
  needs attention.
- **P3.** A list names every waiting and refused change. A refused one says why in plain words, shows the person's text and the
  server's, and offers "edit again" and "discard". Causes the app does not know get a general text.
- **P4.** The first load shows progress, and a first load without a network says so. An empty list is never shown as "no todos"
  before a load has succeeded, except for a guest.

**When an app needs an outbox**

- **B1.** The engine sends the final state of a record: three offline edits become one update. Use an outbox when each action
  counts or their order does, such as start, pause and finish, or a message in a chat. The starter has none (see "Out of scope").
- **B2.** An outbox is its own box with one entry per action: key, owner, action, the record's phone `id`, input and time. It
  sends in order, and a retry stops everything behind it. A refused entry becomes a note for the person, and the next one is sent.
- **B3.** It uses the engine's controller, failure table, accounts and wipe. In a run it comes after creates and updates and
  before deletes, so its records have a `serverId`. A record type belongs to the engine or to an outbox, never to both.

**Tests**

Unless noted, they use a fake server that can hold, drop and repeat answers, and a clock the test sets. "Restart" closes the store
and opens it again.

1. Offline create, edit and delete show at once and survive a restart (S4).
2. A create gets its `serverId`; the row's `id` and its children stay the same (S2).
3. The answer to a create is lost: the retry has the same key and input, and one record exists (K2).
4. A restart after each row of "The app is closed at any step" gives the stated result.
5. An edit during a create or update with a lost answer: old attempt first, then an update with a new key and the answer's version
   (K4).
6. A delete during a create with a lost answer deletes the created record; after a refused create it sends nothing (K5).
7. A slow answer does not clear a newer edit (K3).
8. An edit back to the saved value sends nothing (T1).
9. A form opened before a load sends the version it was opened with (T3).
10. An old version is refused, the list is loaded, both texts are there, and nothing is sent until the person decides (K8).
11. A refused version whose saved value equals the change becomes synced (K8).
12. A create first sent 28 days ago is sent, one of 29 days asks, and a never-sent one of 60 days is sent. A clock set back asks
    (K7).
13. Every line of the failure table, each with and without `code`.
14. The wait grows, has its limit, resets, and is skipped by hand but not past `Retry-After` (F1, F2).
15. 100 creates against a limit of 30 a minute all arrive once.
16. A 401 with a valid session, with no answer from iam-service, and with no session (F3).
17. The order of a run with parents, children and deletes (O1).
18. A child waits for its parent, also when the parent is refused (O2).
19. Deleting a workspace with unsent todos asks, then sends one delete; a refusal brings the todos and their changes back (O3).
20. A change during a run is sent by the next one, and two runs never overlap (O4).
21. A load keeps waiting, sent and refused changes, and removes synced rows the server no longer has (L2, L3).
22. A load that fails on its second page changes no row's presence (L2).
23. An unanswered create does not appear twice after a load (L4).
24. Lost membership keeps unsent todos as refused (L5).
25. Every line of the account table, with a restart while a question is open (A2).
26. A wipe removes waiting deletes, is finished after a restart in the middle, and an answer arriving after it writes nothing (A1,
    A4).
27. Signing out by hand with and without unsent changes (A3).
28. Starting without a network keeps the user and the rows (A5).
29. Guest use on and off: the entry, a guest's work after a restart, and sign-in to an empty and to a used account (G1 to G6).
30. An unreadable row and an unreadable box lose nothing without a yes (S6).
31. No log line holds a title, a name, a key or a token.
32. Against the real services with the Auth emulator: changes made offline arrive once after a restart and a dropped answer, and
    an edit on an old version is refused. In a browser, a create from another origin passes.

## Phase 12: Todos and workspaces in the app

**Value:** People can do real work in the starter app, online or offline, and see what is still waiting.
**Done when:** With the network off, a person creates, edits, completes and deletes todos and renames a workspace. After it returns, the
web app shows the same data. Waiting and refused changes are listed, and a refused one can be discarded or edited again.

**Proposed:** members, roles and invitations need a connection, because permissions must be checked live. They show saved data offline.
Invitations use the share sheet.

| Done | Task | Model |
|---|---|---|
| [x] | Refresh the API specs with the services running, and add todo create, edit, complete and delete through the engine. | claude-agent/sonnet |
| [x] | Add workspaces through the engine: create, edit and switch. A todo made in a workspace that is still waiting is sent after it. | claude-agent/sonnet |
| [x] | Add members, roles and invitations: list, change, remove, invite with the system share sheet, and accept an invitation waiting for the signed-in address. Take the approach of mqtizer's `lib/features/workspace`; hide what the role does not allow. | claude-agent/sonnet |
| [x] | Add delete a workspace, through the engine so it also works offline (O1, O3): owners only, with a question that names the number of unsent changes; a refusal brings the workspace and its todos back. | claude-agent/sonnet |
| [x] | Add use without signing in, on in this app behind one setting: "Continue without an account" on the sign-in page, "Sign in" in the settings, the router's rule for guests, and the question when a guest signs in to an account that has workspaces. Follow "Use without signing in" in Phase 11, and test with the setting on and off. | claude-agent/sonnet |
| [x] | Add the list of waiting and refused changes, a small status in the page frame, and a clear message with the server's version when an edit is refused. When saved data cannot be read, offer to retry or to delete it, and delete only after a yes (S6). | claude-agent/sonnet |
| [x] | Add the English and German texts, and update the app's README and the roadmap. | claude-agent/haiku |

## Phase 13: New apps get the engine too

**Value:** A generated Flutter app has the sync engine from the start, and an agent can add a synced record to it.
**Done when:** `pnpm nx run nx-plugin:outside-smoke` generates an app whose engine tests pass. The parity spec proves its engine files
equal the starter's. An agent using the new skill adds a second synced record whose tests pass.

**Ask first:** May the evals run for the new and changed skills?

| Done | Task | Model |
|---|---|---|
| [x] | Add the engine files and tests to the `mobile-app` templates and to the parity spec from Phase 10, with no todo or workspace names in them. | claude-agent/sonnet |
| [x] | Run `flutter analyze` and `flutter test` on the generated app in `tools/nx-plugin/outside-smoke.mjs` when Flutter is installed. | claude-agent/haiku |
| [x] | Write the repo skill for adding a synced record, built from the steps of `flutter-sync-engine`: model, mapping, order, version, tests. The starter app is its example. Add its trigger case, and add it to the skills that `project-files` and `stack-scripts skills` copy. | claude-agent/sonnet |
| [x] | Update `add-flutter-page` for the new structure: provider, localized texts, page frame and route. | claude-agent/haiku |
| [x] | In agentry-labs, with `skill-architect`, update `flutter-sync-engine` to match. The stack is the source; the skill names the stack version its files were taken from. | claude-agent/sonnet |
| [x] | In agentry-labs, with `skill-architect`, compare `flutter-lib-refactor`, `flutter-logging-strategy`, `flutter-quality-gate`, `flutter-brand-icons`, `flutter-bundle-google-fonts` and `flutter-device-scripts-setup` with the starter app. Fix what contradicts it, and propose removing what the stack already does. | claude-agent/sonnet |
| [x] | Write `docs/sync-engine.md` (what it does, limits, when to add an outbox) and register it like the pages in Phase 7. | claude-agent/haiku |

## Phase 14: Profile, settings and account deletion

**Value:** The app has the account screens a store review expects, and a person can delete their account and change their mind.
**Done when:** With Firebase on the Auth emulator, a deleted account is signed out everywhere and cannot use the
app. Restoring within the period brings everything back. A purge after it removes the person's data and, with Firebase, the Firebase
user. A second run changes nothing, and other members keep their workspace. Apple's token is revoked in a run against real Apple.

Apple's token is revoked through Firebase when the person asks for deletion, not at the purge. The web product's `iam-service` uses the same
server code with Better Auth.

**Re-check at the start:** Apple's and Google's current rules for account deletion, and Apple's token revocation through Firebase.
**Ask first:**

- How long can an account be restored? Proposed: 30 days.
- What happens to a workspace whose only owner leaves? Proposed: with other members, they must name a new owner first; without, it goes.
- Does the web product get the restore period too? Proposed: yes, as a setting of `iam-service`, off by default.
- Are photos needed? Proposed: initials or the Google photo, because file upload is outside this plan.

| Done | Task | Model |
|---|---|---|
| [x] | Build deletion, restore and purge in `services/iam-service`. Take the approach of SquadCred's `account-deletion.ts`. Block first, purge later; every step can run again after a crash; revoke Apple's token through Firebase and record a failure so it is tried again; keep audit entries without the name; clear stored idempotency answers. What differs per method stays in its `sign-in/` folder. | claude-agent/opus |
| [x] | Purge the todos that a deleted workspace leaves in todo-service's database, including workspaces deleted before this task, with a dry run. A second run changes nothing. | claude-agent/sonnet |
| [x] | Add a `purge-accounts` target with a dry run that a scheduler calls, since the stack has no scheduled jobs. Describe how to run it daily on Cloud Run. | claude-agent/sonnet |
| [x] | Add profile and settings to the app: name, picture or initials, language, theme, sign out, and app version. | claude-agent/sonnet |
| [x] | Add the delete and restore screens. Ask for a fresh sign-in with the method the person uses, name what is lost and when, and wipe local data. | claude-agent/sonnet |
| [x] | Update the iam and app READMEs and `docs/identity.md`. | claude-agent/haiku |

## Phase 15: Ready for the stores

**Value:** The starter app can be built, signed and released, and takes its own store pictures.
**Done when:** A signed Android bundle and a macOS build come from documented commands. The development and production apps install side
by side. `capture` makes all pictures on made-up data with no network.

| Done | Task | Model |
|---|---|---|
| [x] | Add onboarding: a few skippable pages, shown once, themed from the tokens. | claude-agent/sonnet |
| [x] | Add demo mode for screenshots: made-up data, no network, and impossible in a release build. Point `capture.yaml` at it, with the `app-capture-setup` skill (tool: `tools/capture`). | claude-agent/sonnet |
| [x] | Separate development and production: address, app name, id, and the Firebase project. A production build with a local address fails. | claude-agent/sonnet |
| [x] | Set up release signing for Android and Apple with keys outside the repo. Check whether the `android-signing-backup` skill already covers the Android part. | claude-agent/sonnet |
| [x] | Add a deploy target for the web build on Cloud Run or static hosting, with the headers the app needs. Log the choice. | claude-agent/sonnet |
| [x] | Bring the generator templates and the parity spec up to date with Phases 14 and 15. | claude-agent/sonnet |
| [x] | Update the docs and close the finished `todo-mobile` items in the roadmap. | claude-agent/haiku |

## Phase 16: The app product's website

**Value:** An app has the public website the stores ask for, separate from the app.
**Done when:** The site builds to static pages and passes the bundle, Lighthouse and accessibility checks. A person can delete and
restore an account on it without the app. The store pictures come from `brand-assets` and `capture`.

**Ask first:** Is the blog wanted? Proposed: no, a project can add it later. It is optional in the master list.

| Done | Task | Model |
|---|---|---|
| [x] | Generate `apps/todo-site` with the `deployable-web-app` generator. Make it static, with a landing page, store links, store pictures and no dashboard. English and German. | claude-agent/sonnet |
| [x] | Add privacy policy and terms pages as starting texts with clear gaps to fill in. State on the page source and in the README that they are not legal advice. | claude-agent/haiku |
| [x] | Add account deletion and restore pages with Firebase sign-in, calling the endpoints from Phase 14 from an allowed origin. Test against the emulator. | claude-agent/sonnet |
| [x] | Take the site's pictures from the app's `capture` (skill `app-capture-setup`) and `store-assets` targets, and add the site to `pnpm brand`. | claude-agent/sonnet |
| [x] | Add its deploy setup, budgets, CI jobs and README. | claude-agent/haiku |

## Phase 17: The app product in the init tool, homepage and skill

**Value:** A person can choose the app product and get a Flutter app, its website and the services behind them.
**Done when:** CI creates four kinds of project (web and app, each with and without the example), and each installs, verifies, tests
and builds. An app project holds nothing of Better Auth's app sign-in. The app without the example still has sign-in, workspaces,
settings and the engine. The local homepage offers both products.

| Done | Task | Model |
|---|---|---|
| [x] | Make `--product app` work: the Flutter app and the marketing site stay, `todo-ui` goes, ids come from `--org-id`. It uses Firebase sign-in and refuses `--identity better-auth`. The web product refuses `--identity firebase`. | claude-agent/sonnet |
| [x] | Ask in `init-project` whether people can use the app without signing in, for the app product only: a question with the default no, the flag `--allow-guests`, and the recorded answer. It writes the setting from Phase 12; without a terminal, sign-in is required. The product check makes one app project with it and one without. | claude-agent/sonnet |
| [x] | Make the app product keep the marketing site: today choosing Firebase in `init-project.mjs` and `lib/identity.mjs` removes the web app. | claude-agent/sonnet |
| [x] | Ship `scripts/web/prepare-static-deploy.mjs` through `tools/stack-scripts`, so the site's deploy, e2e and CI targets work in an app project. | claude-agent/haiku |
| [x] | Make `--drop-example` keep the Flutter app and the site. Only the todo feature, service and packages go. | claude-agent/sonnet |
| [x] | Extend the product check and its workflow to the app product: the Flutter tests, the web build and its browser test, with the Auth emulator. Keep the run inside the job's time limit by splitting it. | claude-agent/sonnet |
| [x] | Cover the app product in the command that updates copied files, including the engine files. Test it with an edited engine file. | claude-agent/sonnet |
| [x] | Offer the app product on the homepage and in the quick start, with what Firebase sign-in needs, its next steps and its missing admin screens. | claude-agent/sonnet |
| [x] | Update the public skill and the prompt for the app product, with trigger cases. Run the evals with a yes. | claude-agent/sonnet |
| [x] | Update the README, `docs/choosing-a-product.md`, `docs/overview.md`, `docs/identity.md` and `docs/generators.md`. | claude-agent/haiku |

## Phase 18: Release the app product

**Value:** Anyone can start an app product from the public website and npm.
**Done when:** The homepage's app command makes a project from public npm that verifies and runs on a phone, a Mac and the web. The
trial web product from Phase 8 upgrades to this version with the documented steps.

**Cannot be undone:** the npm publishes.

| Done | Task | Model |
|---|---|---|
| [ ] | Rehearse the release against the local registry. Create an app product from it and run it on real devices. | claude-agent/sonnet |
| [ ] | Upgrade the trial web product with `docs/upgrading.md`: packages, copied files and migrations. Fix the command or the page where it falls short. | claude-agent/sonnet |
| [ ] | Bump, write changelogs with the "Copied files" section, and run the release plan. With a yes for each: push, pull request, merge, then a first publish if any package is new, tag. | claude-agent/sonnet |
| [ ] | Check from public npm with the homepage's exact commands for both products, then recreate `feat/starter` from `main` if Phases 19 and 20 are open. | claude-agent/sonnet |

## Phase 19: Move the existing projects to the packages

**Value:** The user's own projects get stack updates from npm, and nothing depends on the sync script.
**Done when:** No project has a `stack-sync.json`, and each one's own checks pass. Each README has the right badge.

It can start after Phase 8 and run beside other phases, one project at a time. The work stays uncommitted in each repo until the user
asks. Projects with uncommitted work on 2026-12-29 (`arya-folio`, `nisha-portfolio`, `DeskMate`, `netwrite`) need the user's go-ahead
first. The free pool is not allowed here.

| Done | Task | Model |
|---|---|---|
| [ ] | SquadCred: show the user a summary of the waiting move and its check results. The user reviews and commits. | claude-agent/sonnet |
| [ ] | `arya-folio`: check the waiting move to `brand-assets`, then finish it as the row below describes. Write the steps down as the pattern for the others. | claude-agent/sonnet |
| [ ] | `commit-gpt`, `immich-photo-cleaner`, `nisha-portfolio`: replace the synced files with `@gentlemans-stack/biome-config` and `@gentlemans-stack/brand-assets`, remove `stack-sync.json`, the sync script and its CI step, add the badge, and run the project's checks. | claude-agent/haiku |
| [ ] | `OpenCouch`, `heimstream`, `murmur`, `nearpane`, `netwrite`, `router_radar`: the same. They sync only the image tool and the help script. | claude-agent/haiku |
| [ ] | `DeskMate`: also move the Flutter scripts, agent hooks and `analysis_options.yaml`. Its own `libs/auth` stays unless the user wants otherwise. | claude-agent/sonnet |
| [ ] | mqtizer, step 1: replace the synced `libs`, `connectors`, `platforms/gcp`, scripts and skills with the npm packages. User ids, workspaces and roles stay as they are. This is enough to delete its `stack-sync.json`. | claude-agent/sonnet |
| [ ] | mqtizer, step 2: write its own plan in its repo with the `phased-plan` skill for moving to iam-service: Firebase ids to IAM users, its workspaces and roles, a rehearsal on a copy of the data, and a way back. Do not start it here. | claude-agent/opus |

## Phase 20: Delete the sync script

**Value:** One way to use the stack is left, so nobody follows the old one.
**Done when:** `git grep` finds `sync-from-stack` and `stack-sync` only in changelogs, learnings and the finished plan. `pnpm verify`,
`pnpm test:scripts` and `node scripts/checks/docs-lint.mjs` pass.

**Before starting:** check that all twelve projects are done. If Phase 18 is already out, this ships in its own pull request.

| Done | Task | Model |
|---|---|---|
| [ ] | Delete `scripts/project/sync-from-stack.mjs`, the `stack-sync` job in `.github/workflows/_verify.yml`, and every mention in `init-project`, the generators' templates and specs, `.editorconfig`, the skills and the docs. Rebuild `docs/scripts.md`. | claude-agent/sonnet |
| [ ] | Remove "Starter for everyone", "New projects on the published packages" and the finished Packaging entries, and add one line under Built. Files: `docs/backlog.md` | freellmapi/auto:coder |
| [ ] | Move what is worth keeping from this plan into the docs and `.trail/learnings`. Then, with a yes, delete `docs/starter-plan.md` and `docs/starter-master-list.md`, as the roadmap keeps no finished plans. | claude-agent/sonnet |

## Where each item is covered

| Master list part | Phases |
|---|---|
| 1. Packages | 1 (every package each release). Workspace and audit packages, `iam-service` (2), design system and email templates: decided, copied source |
| 2. The init tool | 3 (web), 17 (app), 4 (later changes to copied files) |
| 3. Web product, to beta | 5 (old versions, idempotency), 6 (migrations, backups, deploy, IAM items, invitation mails), 8 (trial product) |
| 4. Flutter foundation | 9 (macOS, phones, browsers), 10 (base, languages, layouts), 11 (engine), 12 (todos, workspaces), 13 (generator, skill), 14 (profile, deletion), 15 (onboarding, demo, signing, settings, web deploy) |
| 5. App product's website | 16. The blog is left out unless the user wants it |
| 6. Homepage and docs | 7, 13 (sync engine page), 17 (app product) |
| 7. Agent skills and prompt | 7, 13, 17 |
| 8. Existing projects | 19, 20. mqtizer's identity move gets its own plan |

## Out of scope

- Windows, Linux, the backoffice web app, billing, notifications and file upload.
- Publishing the design system, the form builder, the email templates, `iam-service` or the workspace and audit packages as packages.
  They are copied source.
- A Dart package for the sync engine, and an outbox in the starter app, which has no actions whose order matters.
- Merging two versions of a record field by field. The server refuses the older edit.
- Switching a project between products or sign-in methods after it was made, and both methods in one project.
- Better Auth and social sign-in in the Flutter app, until later ([backlog.md](backlog.md)).
- Passkeys and two-factor sign-in in the Flutter app.
- A `gentlemans-stack` command-line tool, other clouds, and links that open the app from an invitation.
- Moving mqtizer's accounts to iam-service, and any product code from SquadCred or mqtizer.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-29 | Two products. Web: one TanStack app, Better Auth. App: a Flutter app and a marketing site, Firebase sign-in exchanged for a Better Auth session. Web launches first, as a beta. |
| 2026-12-29 | New projects install the shared TypeScript code from npm. Five workspace and audit packages get published. iam-service becomes a thin copy. |
| 2026-12-29 | The design system, with its form builder, and the email templates are copied source that the project owns. This replaces an earlier choice to publish the form builder. Design tokens are always the project's own. |
| 2026-12-29 | Every release publishes every package at the same version. |
| 2026-12-29 | The sync engine is part of the Flutter app's code, based on the `flutter-sync-engine` skill, with SquadCred's and mqtizer's safeguards. An edit made on an old version is refused, and the user is told. |
| 2026-12-29 | One branch, two release points. The web beta and the app product are the only times something new must be on npm. |
| 2026-12-29 | Later changes to copied files arrive through a command the user runs (Phase 4). The design system, the email templates (assumed to follow the same rule) and `iam-service` are left out unless the user chooses each one and confirms twice. |
| 2026-12-29 | Proposed: the iam package is `libs/iam` with its own layer zone, and the Firebase method sits in `platforms/gcp/auth-firebase`, because the core never imports a cloud. The Phase 2 boundary confirms or changes it. |
| 2026-12-29 | Proposed: the record version and idempotency come before the beta, because the workspace contracts are published there and a later change would break projects. |
| 2026-12-29 | Proposed: idempotency keys are kept 30 days in MongoDB, in the same transaction as the write. Redis would hold them in memory, and a crash between the write and the saved answer still allows a double. |
| 2026-12-29 | Proposed: the homepage command downloads a release tag, not `main`, whose version can be ahead of npm. "Beta" is a label on the website, not in the version number. |
| 2026-12-29 | Proposed: a Cloud Run setup for iam-service. The roadmap lists it under "Not planned"; the newer master list asks for it. The web app gets one too, since it has none and the beta needs it. |
| 2026-12-29 | Proposed: the macOS sign-in test comes before the sync engine, unlike the master list's order, because its result can change what the app product promises. |
| 2026-12-29 | Proposed: in the app product, invitations are shared through the phone's share sheet and appear in the app for the invited address. A Firebase project has no mail setup. |
| 2026-12-29 | Phase 0 result: a Better Auth project with no shared source installs from the local registry at 1.5.0-rc.0, passes typecheck, tests (without the Flutter app), builds, the Docker build of `iam-service`, and an e2e run that signs a person up and creates a workspace. The rows below are what had to change by hand; Phase 3 turns them into code. |
| 2026-12-29 | Phase 0: `init-project` renames the published packages to the project's scope, in manifests and imports. They must keep `@gentlemans-stack/`. |
| 2026-12-29 | Phase 0: `init-project` strips the `publish:npm` tags, so the list of published packages cannot be read from the finished project. Read it before that step, or ship it as data. |
| 2026-12-29 | Phase 0: ranges must be `catalog:`, with each published package in the `pnpm-workspace.yaml` catalog at the version. With a plain version, `sync-deploy-deps` fails. |
| 2026-12-29 | Phase 0: after the folders are gone, `pnpm nx sync` fixes the tsconfig references, the install rewrites the lockfile, and `pnpm fix` re-sorts imports (26 files). |
| 2026-12-29 | Phase 0: `nx-plugin`, `brand-assets`, `stack-scripts` and `capture` are not dev dependencies of the project, so generators and `pnpm brand` fail once their folders are gone. `shoot-dashboards.mjs` also reads `tools/brand-assets`. Add the dev dependencies and change these paths. |
| 2026-12-29 | Phase 0: `docs-lint` reports 48 missing paths and links in 32 files (skills and READMEs). `.fallowrc.json` keeps zones that match no file. `deploy-cloud-run.yml` still points at `platforms/gcp/cloud-run`. |
| 2026-12-29 | Phase 0: fixed in the stack: the two domains lacked `@types/node`, and a package that depends on `@orpc/contract` alone did not name the optional `@opentelemetry/api` peer (`build-package.mjs`). |
| 2026-12-29 | Phase 0: not covered: the Flutter app, the other Docker image, the `todo`-free project, and pnpm's minimum release age against a real, freshly published version. |
| 2026-12-29 | Phase 1: all rows ran inline, including the haiku and free-pool ones, as each was a few lines. The done check read a `git write-tree` of a temporary clone, so it needed no commit. |
| 2026-12-29 | Phase 1: `release-prep` in agentry-labs is changed and not committed there. The installed copy on the shelf is not updated. |
| 2026-12-29 | Phase 1: a release now publishes every package, so each new package needs its first publish by hand before the next tag. |
| 2026-12-29 | The user dropped the iam package and the publishing of the five workspace and audit packages. They are copied source, can be left out, and workspaces can be renamed (team, space) at creation. Phase 2 is rewritten; Phase 3 gained two rows. |
| 2026-12-29 | The five packages were never on npm, so undoing their publish setup breaks nobody. The domains keep `@types/node`, and the `build-package.mjs` fix stays. |
| 2026-12-29 | Confirmed in Better Auth 1.7.32: it reads `BETTER_AUTH_SECRETS` and `BETTER_AUTH_TRUSTED_ORIGINS` itself. `iam-service` now refuses both. |
| 2026-12-29 | `pnpm` run from inside `services/iam-service` fails on its committed `pnpm-workspace.yaml` (used for Docker). Run commands from the repo root. |
| 2026-12-29 | Phase 2: `check-identity.mjs --identity better-auth` passed. The Firebase run was not done locally. |
| 2026-12-29 | Phase 3: `check-identity.mjs` publishes the packages to a registry on the runner; only the `@gentlemans-stack` scope resolves there. The name and flags of the script stay until the app product adds a second product. |
| 2026-12-29 | Phase 3: on 2026-12-29 the Better Auth project passed every step from packages. The Firebase project passed all but the browser test (no `chromedriver` on that machine). Neither was run with `--drop-example`, which still deletes the web app. |
| 2026-12-29 | Phase 3: a `design-system` test run failed once in a generated project (2 of 152) and passed on every rerun. Cause unknown. |
| 2026-12-29 | Phase 3: the Firebase emulator settings moved to `LOCAL_INFRA/firebase.json`, because the package folder they sat in is now installed from npm. |
| 2026-12-29 | Phase 3: Flutter leaves only the Better Auth web product (`scripts/project/lib/product.mjs`). The token cache globs, `.editorconfig`, the brand and capture pages and `learnings.md` still name Flutter, so `mobile-app` keeps working for an app added later. |
| 2026-12-29 | Phase 3: `--drop-example` keeps the web app (`scripts/project/lib/example.mjs`). Better Auth passed every step with and without it. Its end-to-end tests and capture have not been run in a generated project. |
| 2026-12-29 | Phase 3: a new project keeps the stack's MIT notice as `LICENSE-gentlemans-stack`, and loses `CODEOWNERS` when no repository is given. |
| 2026-12-29 | Phase 3: `--no-sign-in` removes screenshot capture, the tracing and error-reporting browser tests and the mail-jobs dashboard, and its service is open to anyone who can reach it. Not run: browser tests, image builds and CI for that variant. |
| 2026-12-29 | Phase 4: the command is `stack-scripts update`. It installs, syncs and formats both temporary copies, leaves `pnpm-lock.yaml` and skills out of the merge, and keeps each manifest's `version` as the project has it. |
| 2026-12-29 | Phase 4: the owned parts are offered only at a terminal, without `--yes` and with no agent or CI variable set. A program that opens its own terminal and unsets those variables could still type the answers. |
| 2026-12-29 | Phase 4: security fixes are read from the root `CHANGELOG.md`, as lines starting `- Security:` under a release's `### Copied files`. The changelog rule (the last row) must use that form. |
| 2026-12-29 | Phase 4: `gentlemans-stack.config.json` with the recorded answers was rejected by `docker-build`, `bump` and the Flutter scripts as holding unknown keys. `scripts/lib/project.mjs` now allows the recorded keys. A project also needs `@gentlemans-stack/scripts` with this fix. |
| 2026-12-29 | Phase 4: seen in a generated project: `apps/<web>/project.inlang` has no `.gitignore`, so paraglide's cache can be committed and then fails `pnpm check`. Not fixed. |
| 2026-12-29 | Phase 5: "The write protocol" is decided. It confirms the 30 days in MongoDB, needs no change to `contract-kit`, and adds one to `idempotency`. In a throwaway run on a replica set, two parallel updates of a record without a version let exactly one through, with and without transactions. |
| 2026-12-29 | Removed the `setup-project` skill: the public skill of Phase 7 and the homepage prompt replace it. Its steps (Firebase setup, leftovers after `--drop-example`) are in git at `5f22a8f`. |
| 2026-12-29 | The user decided: no real Google Cloud deploy. Deploy work is checked by dry run only, and the Phase 7 website must say so. |
| 2026-12-29 | Phase 6: a small runner of our own, not `migrate-mongo`. That one looks for a lock and then writes one, so two runs can both start; its lock is never renewed, and a second run fails instead of waiting; it loads step files from a folder, which a bundled service does not have. |
| 2026-12-29 | Phase 6: a finished step is recorded, and an interrupted one runs again from its start, so every step must be safe to repeat. Steps are not wrapped in a transaction, which MongoDB ends after 60 seconds. |
| 2026-12-29 | Phase 6: each service has its own list, lock and records (`scope`) in the shared database. The steps live in the domain that owns the collection; one service runs them. `migrate.ts` needs only the database's settings. |
| 2026-12-29 | Phase 6: `migrate.js` is in the service's image. Running it before the new version takes traffic is the task of the Cloud Run row. |
| 2026-12-29 | Phase 6: the backup is `mongodump --oplog` of the whole server. Restore empties the app database and runs without `--drop`: with it, `mongorestore` replaced its own login halfway and created no indexes. |
| 2026-12-29 | Phase 6: invitation mails are English, like the other mails. The link is the same as the copied one, with the token in its path, so a web server's request log holds it once opened. |
| 2026-12-30 | The user added: Cloud Run is a ready-made option, not a requirement. The services and the web app ship as Dockerfiles that run on any Docker host; other hosts need their own deploy settings. |
| 2026-12-30 | Phase 6: a deploy with `SERVICE_MIGRATE=true` runs `migrate.js` as a Cloud Run job before the new revision. iam-service keeps one instance with CPU always allocated for its mail worker. |
| 2026-12-30 | Phase 6: separate database users are made by `scripts/infra/mongo-users.mjs`; tried against a throwaway replica set with authentication, not Atlas. |
| 2026-12-30 | Phase 7: the homepage downloads the tag of the root `package.json` version. `v1.4.0`'s `init-project` has no `--product`, so Phase 8 must bump the version before the site is deployed. The spec runs the copied command with `--dry-run` against this checkout, not against the tag. |
| 2026-12-30 | Phase 7: the public skill is one file in `skills/gentlemans-stack/`, so the homepage prompt can give its address. The eval plugin loads it through a link in `.claude/public-skills`; a link in `.claude/skills` would ship it in `@gentlemans-stack/scripts`. `pnpm bump` updates its release tag. |
| 2026-12-30 | Phase 7 trials, one run each. Claude Code asked for the missing answers and installed nothing. OpenCode (`build` agent, model `auto`) answered its own questions, downloaded v1.4.0, installed and wrote code until stopped. The skill then gained "Only the user's reply is a yes", which is not tried. |
| 2026-12-30 | Phase 8 trial (`bookmarks`, `--drop-example`, local registry, built twice): fixed the init preview without a terminal, the deploy workflow calling `platforms/`, the deploy taking a service folder as the project root, `TODO_UI_OTEL_COLLECTOR_URL` (now `WEB_APP_OTEL_COLLECTOR_URL`), and the generators (code that failed `pnpm check`, no web app origin or IAM address for an `--auth=iam` service, `.env.example` not updated, a README saying no handlers were written). |
| 2026-12-30 | Phase 8 trial, not fixed: every generated service gets port 33003; `deploy-cloud-run.sh --help` names `platforms/`; `vitest.config.ts` prints a Vite `configLoader` warning on each generator run. |
| 2026-12-31 | The user decided: whoever creates an app product chooses its sign-in, Firebase or Better Auth with Google, Apple, GitHub and Discord and no Firebase. A project has one and cannot switch. This replaces "Firebase sign-in" as the only choice in the first row of this log. The web product does not change. |
| 2026-12-31 | Proposed: Better Auth uses ID tokens for Google on phones and Mac and for Apple on Apple devices, and one browser handoff of our own for everything else, also on web. Read in Better Auth 1.7.32: the provider's return needs a cookie set in the same browser, and `oauth-popup` sends the token to the opener, is experimental and conflicts with our opener header. |
| 2026-12-31 | Proposed: accounts join by themselves only on an address verified on both sides, crash reports use one service for both sign-in methods, and Apple's token is revoked at the deletion request. Open for the user: email and password in Better Auth apps (Phase 9) and the crash service (Phase 15). |
| 2026-12-31 | Better Auth apps keep email and password beside social login. Crash reporting leaves this plan and goes to the roadmap. |
| 2026-12-31 | Phase 9: the browser handoff ends in Better Auth's callback itself, not on a page after it. A page would have to read the session cookie, which could belong to someone already signed in to the website. The callback's session is deleted, its cookie is not sent, and the app gets its own session at the exchange. |
| 2026-12-31 | Phase 9: the code comes back after `#`, like invitation links, so no web server logs it. It lives a minute, and a wrong secret uses it up. |
| 2026-12-31 | Phase 9: an app's own scheme cannot stop another app on the phone from claiming it and starting a sign-in of its own (RFC 8252, 8.6). Only an `https` address tied to the app does. Both kinds can be listed. Open for the user: which one the starter app uses. |
| 2026-12-31 | Phase 9: Better Auth asks no second factor after a provider sign-in, so neither does the handoff. |
| 2026-12-31 | Phase 9: sign-ins through a provider were missing from the audit feed, because Better Auth ends them with a thrown redirect. Fixed in `account-audit.ts`. |
| 2026-12-31 | Phase 9: Apple's docs say the ID token carries the address on every sign-in; Better Auth's say only on the first. Not settled until the test on a phone. |
| 2026-12-31 | Phase 9: the console steps for Google, Apple and GitHub are in the iam-service README, beside Firebase's, so a project with the other sign-in drops them with the section. |
| 2026-12-31 | Decided by the user: the proof returns to the app through its own scheme, and an `https` app link replaces it before release. A provider sign-in asking no second factor is accepted and documented. |
| 2026-12-31 | Phase 9 parked by the user: setting up the providers is too much for now. 1.5.0 is released first, with the server side in it. |
| 2026-12-31 | Decided by the user: the app product ships with Firebase sign-in only. Better Auth with social login in the Flutter app comes later, from the roadmap. This replaces the choice of sign-in for app products above, and unparks Phase 9 for Firebase. |
| 2026-12-31 | Decided by the user: the Android app has no Sign in with Apple. The web build keeps it in every browser, also on Android, so a Services ID and key are needed for the web only. |
| 2026-12-31 | Decided by the user: the app can be used without signing in, and the developer chooses it when making a project. Proposed with it: the flag `--allow-guests`, off without a terminal, and on in this repo's example app. The question waits for Phase 17, because `init-project` still refuses `--product app`. |
| 2026-12-31 | Phase 11: "The sync engine" is written. Unlike the `flutter-sync-engine` skill and mqtizer, a row keeps the id made on the phone and holds the server's id beside it, so nothing is moved to a new id. A sent change is frozen until its answer is known, so a later edit cannot clash with it. |
| 2026-12-31 | Phase 11, found in the code: browsers may not send `idempotency-key`, todo-service answers 401 when iam-service is down, the app signs out when it starts offline, and a deleted workspace leaves its todos in the database. The first three got rows in Phase 11; the last belongs to the purge in Phase 14. |
| 2026-12-31 | Decided by the user: the app installs `hive_ce`, `hive_ce_flutter` and `connectivity_plus`. |
| 2026-12-31 | Decided by the user: the web build does not keep unsent changes after a reload (S7). |
| 2026-12-31 | Phase 12: the app deletes a workspace through the sync engine, so it works offline. Only the owner sees it, as the server allows. The server keeps the deleted workspace's todos; Phase 14 has a row to purge them. |
| 2026-12-31 | Phase 13: a generated app has the engine but no sign-in, so it sends nothing until one is added. CI has no Flutter in the outside-smoke job, so the generated app's analyze and tests run only on a machine with Flutter. |
| 2026-12-31 | Decided by the user for Phase 14: 30 days to restore; a sole owner names a new owner first, and a workspace with no other member is deleted; the web product gets restore as a setting, off by default; no photo upload. |
| 2027-01-01 | Phase 14: built and tested on the Auth emulator and fakes. Not run: Apple token revocation against real Apple, the app's delete and restore screens against a real service, the Cloud Run scheduler commands, and the Firebase browser test of `check-identity.mjs` (its database ports were taken). |
| 2027-01-01 | Phase 14, open: with a restore period on, the web app has no request or restore screen, and Better Auth's `delete-user` route is off. It is off by default. |
| 2027-01-01 | Phase 15: the app's web build ships as a Docker image (unprivileged nginx, `pnpm nx docker:build todo-mobile`), so it runs on any Docker host; Cloud Run is the ready option through the existing deploy script. Chosen over Firebase Hosting or a bucket, which would tie the core to one cloud and need the headers written their way. The policy is generated from the build's own addresses. Not deployed: checked by dry run and a local container. |
| 2027-01-01 | Decided by the user: the production app keeps `com.sanyamarya.gentlemansstack` and development adds `.dev`; production uses its own Firebase project. |
| 2027-01-01 | Phase 15, not run: signed iOS and macOS builds, a screenshot capture run (no simulator was booted), and generated apps on a device or in a browser. |
| 2027-01-01 | Decided by the user: no blog on the app's website, and it installs the `firebase` web SDK for Google and Apple sign-in on the account pages. |
| 2027-01-01 | Phase 16, not run: Lighthouse, a real Firebase project with Google or Apple, and popups in Safari and Firefox. |
| 2027-01-01 | Phase 17: the homepage and the public skill offer the app product, labelled beta like the web product. The command and the skill download the tag of the root version, and `v1.5.0` refuses `--product app`, so Phase 18 must bump the version before the site is deployed. The evals were not run. |
| 2027-01-01 | Phase 17: checked locally for web and app projects. Not run: the new CI jobs, native builds of a generated app, the interactive prompts, and updating a real released app project. |
| 2027-01-01 | Decided by the user: the app product carries no beta label. This replaces the label in the Phase 17 row above; the web product keeps its own. |
