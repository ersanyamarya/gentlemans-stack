---
title: Identity and workspaces
description: How iam-service signs people in, how another service learns who is calling, and how workspace roles decide what a caller may do.
---

# Identity and workspaces

## What it does

`services/iam-service` is the one service that knows who a person is. It signs people in, keeps their sessions with
Better Auth, and owns workspaces, members, invitations and the audit feed. Every other service asks it who is calling and
never reads its user data.

## How it works

![Other services ask IAM for the session; only IAM reads the auth collections in MongoDB](diagrams/iam-boundary.svg)

`services/iam-service/src/lib/sign-in/index.ts` names the sign-in method. Sessions, workspaces and roles work the same
with either method:

- Sessions. Better Auth is mounted at `/api/auth` on iam-service. A browser gets a session cookie; a non-browser client
  reads a bearer token from the `set-auth-token` response header and sends it as `Authorization: Bearer`.
- The mobile app. `apps/todo-mobile` sends no cookies, keeps the token in the platform's secure storage and sends it to
  iam-service and todo-service.
- Session check. todo-service passes the caller's cookie or token to iam-service's `get-session` endpoint with the
  cookie cache off, and caches the answer for `TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS` (60 seconds by default).
- Workspaces. A workspace has members with one of four roles: `owner`, `admin`, `member` or `viewer`. Each role lists
  every intent it may perform, such as `todo:read` or `member:invite`, with no implicit inheritance.
- Permission check. The intent guard looks up the caller's role in the workspace named by the input's `workspaceId`
  and refuses an intent the role does not list.
- Two kinds of role. Workspace roles are per workspace. Better Auth's `admin` plugin adds one application-wide `admin`
  role for administration, and sign-up never grants it.
- Invites. Accepting one requires a verified email address (`email_unverified`).
- Deleting an account. The account is blocked at once: every session ends, sign-in is refused, and the person leaves shared
  workspaces. A daily job erases it when the restore period (`IAM_SERVICE_ACCOUNT_RESTORE_DAYS`) is over; until then the person can
  restore it. The only owner of a workspace with other members names a new owner first. A workspace with nobody else in it
  goes with the account. The steps and the job are in the [service README](../services/iam-service/README.md#account-deletion).

![How a browser or an app call is checked: todo-service asks iam-service with the cookie cache off and caches the answer for the TTL](diagrams/auth-session-flow.svg)

### Better Auth sign-in

- People sign in with email and password. It also has two-factor, passkeys, and sign-in and linking with
  Google, Apple, GitHub and Discord, each off until its settings are set. `todo-ui` has
  buttons only for linking GitHub and Discord. Passwords are hashed in the `account` collection.
- `apps/todo-ui` is the web app, with the account page and the admin portal.
- The mobile app signs in with email and password. A two-factor account still gets a `set-auth-token`, for a session IAM
  has already deleted, so the app checks `twoFactorRedirect` in the body first. Two-factor is not supported on mobile yet.
- An app can also sign in with a provider: with an ID token from Google or Apple, or through the browser. The browser hands the app a
  code that works once, for a minute, and only with a secret the app kept. This is off until the app's address is listed. The mobile
  app does not use it yet. The steps, the threats and the provider setup are in the
  [service README](../services/iam-service/README.md#sign-in-through-the-browser-for-an-app).
- A provider joins an existing account only when both sides have verified the same address.
- Verification is not required to sign in, so the verification mail is what makes invites work. A reset ends every session.
- IAM queues the reset and verification mails without making the request wait, so no answer shows that an account exists.
- A deleted account is erased at once by default; the restore period is off.
- The code is in `services/iam-service/src/lib/sign-in/better-auth/`; `connectors/queue-connector` wraps BullMQ.

![Better Auth queues a mail in Redis and answers at once; a worker in iam-service sends it over SMTP, and a failed send goes back to the queue](diagrams/account-mail-queue.svg)

Creating an invitation queues a mail to the invited address too, with the same link the inviter can copy, but only when the
inviter's own email is verified. Otherwise nothing is mailed, the response says `mailed: false` and the web app tells the
inviter to send the link. The mail is limited like the others, to 3 per address in 15 minutes; the invitation and its link
to copy are not affected. The link carries the token after `#`, so no web server or request log sees it. A signed-out
visitor keeps the fragment through the login and sign-up pages.

A mail whose link has expired is dropped instead of sent. While Redis is down a mail is sent once, directly, without
retries, and it can be sent twice if the worker dies while sending.

### Firebase sign-in

- People sign in to Firebase with email, Google or Apple; the Android app leaves Apple out. The app sends the Firebase ID token to iam-service, which turns
  it into a Better Auth session. Only a verified email from one of those three providers gets one.
- `apps/todo-mobile` is the app on iOS, Android and the web. In a browser it sends an `Origin`, so both services' trusted
  origins must list it, and it keeps the token in the browser's storage. There is no React web app or admin portal.
- Firebase keeps the passwords and sends the verification and reset mails.
- Better Auth's own sign-up, password and account routes are off.
- A product can read unsigned tokens from the Firebase Auth emulator with `createFirebaseEmulatorAuthProvider` from
  `@gentlemans-stack/auth-firebase/emulator`. It needs `NODE_ENV` set to `development` or `test` and a non-empty
  `FIREBASE_AUTH_EMULATOR_HOST`, and it accepts any project ID. It always refuses on Cloud Run (`K_SERVICE` set). A deployed service must never run with these settings.
  `iam-service` keeps its own emulator setup.
- Block a person with a Better Auth ban. Disabling them in Firebase leaves their open sessions working.
- A deleted account can be restored for 30 days by default. Deleting needs a new Firebase sign-in, and for an Apple user a new
  Apple code, because Firebase keeps no Apple token to revoke.
- The code is in `services/iam-service/src/lib/sign-in/firebase/`. Setup, the emulator and the operator steps are in the
  [service README](../services/iam-service/README.md#firebase-sign-in).

### Which to choose

`init-project` decides it with the product. The web product uses Better Auth, and `--no-sign-in` leaves sign-in out. The
app product (`--product app`) uses Firebase, and refuses `--identity better-auth`. By default people must sign in to the
app; `--allow-guests` lets them use it without. A project cannot switch later.

| Subject | Better Auth | Firebase |
| --- | --- | --- |
| Web app | `todo-ui` (React) | the Flutter app |
| Sign-in | email; iam-service also takes Google, Apple, GitHub and Discord | email, Google, Apple (not in the Android app) |
| Two-factor and passkeys | yes, on the web | no |
| Mails | sent by iam-service over SMTP | sent by Firebase |
| Audit feed | sign-ins, password, two-factor and passkey changes | sign-ins; password changes happen in Firebase and are not listed |
| Blocking a person | ban in the admin portal | ban through the admin API |
| Passwords live in | your MongoDB | Firebase |

## Known limits

- A banned person's browser, or one whose session was revoked, can still be shown as signed in for up to 300 seconds. iam-service's
  `get-session` answers a browser from a signed cookie for `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` (default and most 300).
  Set it lower, down to 1, to shorten this; each browser session check then reads the database more often. Services are not
  affected by the cookie: they ask with it off, and todo-service keeps the answer for
  `TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS` (60 seconds).
- Deleting an account does not erase data in other services. Each service with such data needs its own purge.
- Other services can be kept out of the sign-in data only with [separate database users](database-users.md).

## Why it's this way

- Database sessions can be revoked. A bearer request is checked against the database every time, and a cached session
  in todo-service lives at most one TTL after it is revoked.
- Workspaces and roles belong to the stack with either method, so a handler's role checks are written once.
- The collections can hold password hashes. Keeping them in one service keeps that data behind one boundary that a
  script can check.
- Deletion blocks first and erases later, so a mistake or a stolen phone can be undone, and a crash halfway leaves a blocked
  account instead of a half-working one.
- Roles list their intents in full, so reading one list tells you everything a role may do.
- The trade-offs against other auth libraries are in [the stack page](stack-backend.md#better-auth).

## In the code

- `services/iam-service/src/lib/auth.ts` sets up Better Auth around the sign-in method in `src/lib/sign-in/`, and
  `handlers/` holds the workspace procedures. The [service README](../services/iam-service/README.md) lists every
  procedure, intent and server rule.
- `models/workspace-model/src/workspace-model.ts` defines the roles and the intents each role may perform.
- `domains/workspace-domain` stores workspaces, members and invitations. todo-service reads it only to find a member's role.
- `libs/auth` holds the provider contract and `createAuthenticateMiddleware`; `libs/auth-iam` holds
  `createIamSessionAuthProvider` and `createRequireIntent`.
- `scripts/checks/check-iam-boundary.mjs`, run by `pnpm check:iam-boundary`, fails when code outside iam-service names
  Better Auth's collections.

## Rules

- Only iam-service reads `user`, `session`, `account`, `verification`, `twoFactor` and `passkey`.
- An admin acting as another user (impersonation) is recorded at the start and the end, with the admin as the actor.
- Deploy iam-service with `purge-accounts --apply` scheduled once a day. Without it, deleted accounts are never erased.
- A new procedure declares its `intent` in the contract meta; the intent guard does the check.
- A new service gets IAM sign-in from the generator flag `--auth=iam` (see [generators](generators.md)).
- MongoDB must run as a replica set everywhere, because Better Auth writes in transactions.
