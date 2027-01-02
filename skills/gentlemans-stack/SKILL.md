---
name: gentlemans-stack
description: Guide to Gentleman's Stack, a starter for a web app (TanStack Start, Better Auth) or a mobile app (Flutter, Firebase sign-in) with TypeScript APIs, workspaces and Nx generators, published as @gentlemans-stack/* on npm. Use when the user wants to start a new web app, mobile app or product on Gentleman's Stack, add its packages or generators to an existing project, upgrade a project made from it, work in a project that depends on @gentlemans-stack packages, or find its documentation.
---

# Gentleman's Stack

Website: <https://gentlemans-stack.sanyamarya.com/>. Source: <https://github.com/ersanyamarya/gentlemans-stack>.

Ask before you install, download or start anything (packages, `npx` tools, Docker containers), and before you commit, push or
deploy. One question may cover several steps when it names each of them.

Only the user's reply is a yes. After you ask, end your turn and wait. In a run where nobody can reply, stop at the question:
do not answer it yourself, do not assume consent and do not carry on with defaults.

## Pick the job

- No project yet: [start a project](#start-a-project).
- A `gentlemans-stack.config.json` or an `@gentlemans-stack/*` dependency: [work in the project](#work-in-the-project).
- A project that does not use the stack yet: [add packages](#add-packages-to-an-existing-project).
- A question: [find the documentation](#find-the-documentation).

## Start a project

1. Check what the stack can do. It makes one of two products (the web one is in beta), on MongoDB and Redis. The product cannot be
   changed later, and there is no billing, no notifications, no file upload, and no cloud deploy checked on a real project.
   Tell the user which of their requirements the stack does not cover before you go on.

   | Product | `--product` | What it is | Sign-in |
   | --- | --- | --- | --- |
   | Web | `web` | A TanStack Start web app with an admin area, workspaces and APIs | Better Auth |
   | App | `app` | A Flutter app (iOS, Android, macOS, web), a marketing website with account deletion pages and drafts of the legal texts, and APIs. It syncs changes made offline and has separate development and production builds | Firebase only |

   The app product has **no admin screens**: nobody can list or ban users in the app or on the website.
2. Check `node` (the generated README names the version), `pnpm` and `git` exist, and Docker for running it locally. The app
   product also needs the Flutter SDK. It starts on a local Firebase Auth emulator; before real users it needs the user's
   own Firebase project (a second one for production), the `firebase` and `flutterfire` CLIs, and console steps for Google and
   Apple sign-in. Say so before you download.
3. Take every answer the user already gave. Ask for the rest in one round, and never invent an organisation id or a repository:

   | Answer | Flag | If not given |
   | --- | --- | --- |
   | Web app or mobile app | `--product` | ask |
   | Project slug, kebab-case (also the folder) | `--slug` | ask |
   | Display name | `--name` | Title Case of the slug |
   | Reverse-domain organisation id, such as `com.acme` | `--org-id` | ask |
   | npm scope without `@` | `--scope` | the slug |
   | GitHub `owner/name`, or `none` | `--repo` | ask; `none` is fine |
   | What a group of members is called: `workspace`, `team` or `space` | `--workspace-name` (web only) | `workspace` |
   | Nobody signs in (no sign-in, no workspaces; web only) | `--no-sign-in` | sign-in stays |
   | People can use the app without signing in (app only) | `--allow-guests` | no |
   | Delete the todo example | `--drop-example` | keep it |

   `--no-sign-in` takes no `--workspace-name`. The workspace name and sign-in cannot be changed later, so keep their defaults
   unless the user asked for something else; suggest a better fit as a question.
4. Say what will happen (a download with `npx tiged`, then a dependency install in the new folder) and get a yes. Then download
   the release, in the folder that will hold the project:

   ```bash
   npx tiged "ersanyamarya/gentlemans-stack#v2.0.1" <slug>
   ```

5. Preview, and show the user the warnings and what will be removed:

   ```bash
   node <slug>/scripts/project/init-project.mjs --dry-run --product <web|app> --slug <slug> --name "<name>" --org-id <id> --repo <repo>
   ```

6. Run the same command with `--yes` in place of `--dry-run`. It installs, renames, formats and runs `git init`; it commits
   nothing. `--help` lists every flag. If it says the app product is coming, the downloaded release cannot make it yet: tell the
   user and do not fall back to the web product. If it says the npm registry has no such version, stop and tell the user: nothing was
   changed.
7. In the new folder, read `AGENTS.md` and `README.md`. To run it, follow "Getting started" in `README.md` (ask first: it
   starts Docker containers). For the app product, start the Auth emulator (`pnpm infra:firebase`) too. Follow the Flutter
   app's `README.md` for the run commands and for `firebase-setup`, which connects the user's Firebase project (ask first), and
   the website's `README.md` for its account pages.
8. Build what the user described: [work in the project](#work-in-the-project). Agree a short list of models and endpoints
   before writing code.

## Work in the project

1. Read `AGENTS.md`; its rules win over this file. Load the skill under `.claude/skills` that matches the task.
2. Find the documentation page for the task ([below](#find-the-documentation)) and follow it. The project's own `docs/` holds
   only a few pages; the rest is on the website.
3. Generate new projects instead of copying folders. Read the options first, then preview:

   ```bash
   pnpm nx g @gentlemans-stack/nx-plugin:<generator> --help
   pnpm nx g @gentlemans-stack/nx-plugin:<generator> <options> --dry-run
   ```

   | Need | Generator |
   | --- | --- |
   | Schemas shared by browser and server | `model` |
   | The public API of a service | `contract` |
   | MongoDB collections and repositories | `domain` |
   | A new service | `deployable-service` |
   | A new web app | `deployable-web-app` |
   | An infrastructure adapter | `connector` |
   | Tools for agents over a contract | `mcp-server` |
   | A Flutter app | `mobile-app` |
   | A documentation site | `docs-site` |

   A new endpoint goes model, contract, repository method, handler, docs.
4. Use a stack package before writing your own (authentication, errors, logging, rate limits, cache, queue, email and more).
   Add it with `pnpm add @gentlemans-stack/<name> --filter <package>`, at the version the other stack packages have. Each
   package's README is at `https://www.npmjs.com/package/@gentlemans-stack/<name>`.
5. Check the work with the commands in `AGENTS.md` (`pnpm verify`, the tests, `pnpm exec stack-scripts docs-lint`).
6. To take a later release, follow the [upgrading page](https://gentlemans-stack.sanyamarya.com/docs/upgrading/):
   `pnpm exec stack-scripts update --dry-run` shows what would change.

## Add packages to an existing project

Follow [using the packages](https://gentlemans-stack.sanyamarya.com/docs/using-the-packages/). The project stays as it is; no
`init-project` run.

1. Check it is a pnpm workspace; the generators also need Nx. Say so when it is not, and add nothing.
2. A library: `pnpm add @gentlemans-stack/<name> --filter <package>`.
3. The generators:

   ```bash
   pnpm add -D -w @gentlemans-stack/nx-plugin @nx/devkit @nx/js @nx/node
   pnpm nx g @gentlemans-stack/nx-plugin:project-files --dry-run
   ```

4. Keep every `@gentlemans-stack/*` package at the same version.

## Find the documentation

In the project, look first at `AGENTS.md`, `docs/README.md` and the package's `README.md`. Then fetch the page from the website.
Read the page before you answer or write code; do not answer from memory. Every address below starts with
`https://gentlemans-stack.sanyamarya.com/docs/`.

| Task or question | Page |
| --- | --- |
| What the stack is and ships | `overview/` |
| Web or app product, what is missing | `choosing-a-product/` |
| Offline sync in the Flutter app | `sync-engine/` |
| Packages in an existing project | `using-the-packages/` |
| Upgrading and migrations | `upgrading/` |
| Where code belongs, layers | `architecture/`, `layers/` |
| Add an endpoint | `adding-an-endpoint/` |
| Generators and their flags | `generators/` |
| Middleware order | `request-lifecycle/` |
| Sign-in, roles, workspaces | `identity/` |
| Errors | `errors/` |
| Logging, tracing, metrics | `observability/` |
| Forms | `forms/` |
| Colors, fonts, theme | `tokens/` |
| Logo, favicons, cards | `brand/` |
| Screenshots and videos | `capture/` |
| Flutter app | `adding-a-mobile-app/`, `flutter-targets/` |
| Cloud code and other hosts | `platforms/`, `deploy-fly/` |
| CI and releases | `ci-cd/`, `git-hooks/` |
| Why a tool or rule was chosen | `stack/`, `principles/` |
| One package's API reference | `reference/overview/` |
