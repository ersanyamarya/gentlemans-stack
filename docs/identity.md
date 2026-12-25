---
title: Identity and workspaces
description: How iam-service signs people in, how another service learns who is calling, and how workspace roles decide what a caller may do.
---

# Identity and workspaces

## What it does

`services/iam-service` is the one service that knows who a person is. It signs people in with Better Auth, keeps their
sessions, and owns workspaces, members, invitations and the audit feed. Every other service asks it who is calling and
never reads its user data.

## How it works

![Other services ask IAM for the session; only IAM reads the auth collections in MongoDB](diagrams/iam-boundary.svg)

- Sign-in. Better Auth is mounted at `/api/auth` on iam-service. A browser gets a session cookie; a non-browser
  client gets a bearer token through Better Auth's `bearer` plugin.
- The mobile app is such a client. `apps/todo-mobile` sends no cookies and no `Origin`, reads the token from the
  `set-auth-token` response header after sign-in or sign-up, keeps it in the platform's secure storage and sends it as
  `Authorization: Bearer` to iam-service and todo-service. A two-factor account still gets a `set-auth-token`, for a
  session IAM has already deleted, so the app checks `twoFactorRedirect` in the body first (two-factor sign-in is not
  supported on mobile yet). In a Firebase project the same app also runs in a browser. There it sends an `Origin`, so both services'
  trusted origins must list it, and it keeps the token in the browser's storage.
- Account mails. IAM queues the password reset and verification mails without making the request wait, so no answer
  shows that an account exists. Verification is not required to sign in, and a reset ends every session. Accepting an
  invite does require a verified address (`email_unverified`), so with Better Auth invites need working mail: the
  verification mail is the only way to verify.
- Session check. todo-service passes the caller's cookie or token to iam-service's `get-session` endpoint with the
  cookie cache off, and caches the answer for `TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS` (60 seconds by default).
- Workspaces. A workspace has members with one of four roles: `owner`, `admin`, `member` or `viewer`. Each role lists
  every intent it may perform, such as `todo:read` or `member:invite`, with no implicit inheritance.
- Permission check. The intent guard looks up the caller's role in the workspace named by the input's `workspaceId`
  and refuses an intent the role does not list.
- Two kinds of role. Workspace roles are per workspace. Better Auth's `admin` plugin adds one application-wide `admin`
  role for the admin portal, and sign-up never grants it.

![How a browser or a service call becomes a session: todo-service asks iam-service with the cookie cache off and caches the answer for the TTL](diagrams/auth-session-flow.svg)

Account mails go through a queue, so a mail server outage does not lose them:

![Better Auth queues a mail in Redis and answers at once; a worker in iam-service sends it over SMTP, and a failed send goes back to the queue](diagrams/account-mail-queue.svg)

A mail whose link has expired is dropped instead of sent. While Redis is down a mail is sent once, directly, without retries. The request's trace continues into the job, and a mail can be
sent twice if the worker dies while sending.

## Why it's this way

- Database sessions can be revoked. A bearer request is checked against the database every time, and a cached session
  in todo-service lives at most one TTL after it is revoked.
- Better Auth's collections hold password hashes. Keeping them in one service keeps that data behind one boundary that a
  script can check.
- Roles list their intents in full, so reading one list tells you everything a role may do.
- The trade-offs against other auth libraries are in [the stack page](stack-backend.md#better-auth).

## In the code

- `services/iam-service/src/lib/auth.ts` sets up Better Auth around the sign-in method in `src/lib/sign-in/`, and `handlers/` holds the workspace procedures. The
  [service README](../services/iam-service/README.md) lists every procedure, intent and server rule.
- `models/workspace-model/src/workspace-model.ts` defines the roles and the intents each role may perform.
- `domains/workspace-domain` stores workspaces, members and invitations. todo-service reads it only to find a member's role.
- `services/iam-service/src/lib/sign-in/better-auth/email/` queues and sends the mails; `connectors/queue-connector` wraps BullMQ.
- `libs/auth` holds the provider contract and `createAuthenticateMiddleware`; `libs/auth-iam` holds
  `createIamSessionAuthProvider` and `createRequireIntent`.
- `scripts/checks/check-iam-boundary.mjs`, run by `pnpm check:iam-boundary`, fails when code outside iam-service names Better
  Auth's collections.

## Rules

- Only iam-service reads `user`, `session`, `account`, `verification`, `twoFactor` and `passkey`.
- An admin acting as another user (impersonation) is recorded at the start and the end, with the admin as the actor.
- A new procedure declares its `intent` in the contract meta; the intent guard does the check.
- A new service gets IAM sign-in from the generator flag `--auth=iam` (see [generators](generators.md)).
- MongoDB must run as a replica set everywhere, because Better Auth writes in transactions.
