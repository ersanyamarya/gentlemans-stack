---
title: IAM is one service on Better Auth with cookie and bearer sessions; JWT and tenancy are deferred
author: Sanyam
date: 2026-11-28
branch: main
cost: { minutes: 133, tokens: 810241 }
id: l-d051e0f3
scope: repo
status: active
replaces: l-78ff3a1f
src: agent
touches:
  - apps/todo-ui/README.md
  - docs/account-admin-plan.md
  - docs/backlog.md
  - docs/learnings.md
  - apps/todo-ui/messages/de.json
  - apps/todo-ui/messages/en.json
  - apps/todo-ui/src/features/admin/actions.spec.tsx
  - apps/todo-ui/src/features/admin/admin-user.ts
  - apps/todo-ui/src/features/admin/admin.spec.tsx
  - apps/todo-ui/src/features/admin/ban-dialog.tsx
---

## Decided
- services/iam-service runs Better Auth (admin, bearer, openAPI plugins) at /api/auth, mounted through server-setup's mounts seam, in the shared gentlemans-stack database.
- Sessions are cookies for the browser and bearer tokens for mobile. Other services do not verify JWTs yet; JWT/JWKS is a backlog item.
- Tenants and per-tenant roles are deferred (docs/backlog.md). When built they are checked per request against our own membership data, never put in a token.
- No models or Mongoose schemas for Better Auth's collections.

## Tried and ruled out
- Better Auth's organization plugin: too limited for our workspace/team/tenant model.
- All tenant roles in a JWT: stale after a role change until the token expires.

## Watch out
- Better Auth's cookie cache (300 s) delays bans, revocations and role changes for requests that still carry the cookie.
- Better Auth allows changing your own role; iam-service adds a hooks.before guard (CANNOT_CHANGE_OWN_ROLE).

In the code:
- services/iam-service/src/lib/auth.ts
