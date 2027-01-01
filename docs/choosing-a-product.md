---
title: Choosing a product
description: The web product, which is in beta, and the app product, with what each one includes, what the app product needs and what neither does.
---

# Choosing a product

## What it does

`init-project` makes one of two products. The product is chosen once: a finished project cannot be switched to the other.

| Product | Flag | What it is | Sign-in |
| --- | --- | --- | --- |
| Web (beta) | `--product web`, the default | A TanStack Start web app with an admin area, workspaces and APIs | Better Auth |
| App | `--product app` | A Flutter app, a marketing website and APIs | Firebase only |

The app product holds:

- A Flutter app for iOS, Android, macOS and web, with workspaces, the todo example and settings. It keeps changes made offline
  and sends them later ([sync engine](sync-engine.md)). It has separate development and production builds.
- A static marketing website with privacy policy and terms drafts, and pages to delete and restore an account.
- `iam-service` and `todo-service`.

## How it works

Both products install the stack's shared code from npm and copy the rest, which is yours to change. The web product has no
Flutter app; `mobile-app` ([generators](generators.md)) adds one later.

These flags change what you get (`node scripts/project/init-project.mjs --help` lists all of them):

| Flag | Product | Effect |
| --- | --- | --- |
| `--allow-guests` | app | People can use the app without signing in. The default is no. |
| `--drop-example` | both | Deletes the todo example. The apps, sign-in and workspaces stay. |
| `--no-sign-in` | web | No sign-in and no workspaces: the web app and one service of its own. |
| `--workspace-name team` or `space` | web | What the product calls workspaces. |

### What the app product needs

- The Flutter SDK, and Xcode or the Android SDK for the platforms you build.
- No Firebase project to start: local sign-in uses the Firebase Auth emulator (`pnpm infra:firebase`).
- Before real users, your own Firebase project and the `firebase` and `flutterfire` CLIs. The app's `firebase-setup` target
  connects them. Production uses a second Firebase project.
- Console steps for Google and Apple sign-in, which `firebase-setup` prints. The Android app has no Sign in with Apple.

### After you create an app product

1. Copy `.env.example` to `.env` and set `IAM_SERVICE_AUTH_SECRET`.
2. Run `pnpm infra:up`, then `pnpm infra:firebase` in its own terminal.
3. Serve `iam-service`, and `todo-service` if you kept the example.
4. Run the app with `pnpm nx run <slug>-mobile:run-web -- --dart-define=AUTH_EMULATOR=true`, and the website with
   `pnpm nx dev <slug>-site`
   (port 4300). Its account pages also need `VITE_FIREBASE_API_KEY`, and that address in `IAM_SERVICE_TRUSTED_ORIGINS`.
5. Fill in every gap in the website's privacy policy and terms. They are starting texts, not legal advice.

The Flutter app's and the website's READMEs cover Firebase setup, builds and deploys.

## What is missing

- Billing, notifications and file upload, in either product.
- Admin screens in the app product: nobody can list or ban users in the app or on the website.
- A checked cloud deploy. The Cloud Run deploy was checked by dry run only, never on a real project. Cloud Run is optional:
  the services and apps ship as Dockerfiles, and another host needs its own deploy settings.

The [backlog](backlog.md) lists the rest.

## Why it's this way

- Two fixed products can each be generated and checked from start to end.
- The app product signs in with Firebase only; Better Auth social sign-in in the Flutter app is on the [backlog](backlog.md).

## In the code

- `scripts/project/init-project.mjs` and `scripts/project/lib/product.mjs`.
