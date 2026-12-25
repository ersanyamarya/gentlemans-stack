---
title: "A project has one sign-in method, Better Auth or Firebase, over one IAM service"
author: Sanyam
date: 2026-12-25
branch: feat/identity
cost: { minutes: 3, tokens: 110912 }
id: l-23069a7f
scope: repo
status: active
replaces: l-d051e0f3
src: agent
touches:
  - services/iam-service/src/lib/sign-in/index.ts
  - scripts/project/lib/identity.mjs
  - docs/identity.md
---

## Decided
- services/iam-service keeps sessions, workspaces and intent-based roles in Better Auth for every project. src/lib/sign-in/index.ts names how people sign in: Better Auth itself, or Firebase ID tokens through the better-auth-firebase-auth plugin, pinned.
- init-project --identity picks one and removes the other (scripts/project/lib/identity.mjs), so a project compiles with only its choice. It cannot be switched later.
- Because Firebase becomes a Better Auth session, other services and every role check are the same for both.
- A Firebase project's web app is the Flutter app; todo-ui, passkeys and two-factor are Better Auth only.
- Tenancy and per-workspace roles are our own data, checked per request, not Better Auth's organization plugin and not token claims.

## Tried and ruled out
- Our own IdentityAdapter, get-session for Firebase tokens and the uid as user id: replaced by the plugin, which keeps one session model.
- Better Auth's organization plugin: too limited for the workspace model. Roles in a JWT: stale until the token expires.
- identity=none and an identity flag on the generators: a project chooses once, at creation.

## Watch out
- The plugin checks neither the sign-in method nor, for new users, the email, so iam-service admits only email, google.com and apple.com tokens with a verified email.
- Disabling a person in Firebase leaves their sessions open; block them with a Better Auth ban. Deleting a Firebase user must also remove the Better Auth user.
- If the plugin is abandoned, replace it with a small Better Auth plugin keeping the same paths and account rows, so app and data do not change.
- Better Auth's cookie cache (300 s) still delays bans and role changes for cookie requests.
