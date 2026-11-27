---
title: "Better Auth goes in one new auth service, reusing the existing MongoDB connector and the existing JWT verification"
author: Sanyam
date: 2026-11-27
branch: main
cost: { minutes: 7, tokens: 11376 }
id: l-40bf0f19
scope: repo
status: active
src: agent
touches:
  - libs/auth/src/jwt-auth-provider.ts
  - connectors/mongodb-connector/src/mongodb-connector.ts
  - services/todo-service/src/lib/create-app.ts
  - apps/todo-ui/src/routes/index.tsx
  - apps/todo-ui/src/routes/index.spec.tsx
  - libs/auth/src/provider.ts
  - docs/opinions.md
---

## Decided
- Better Auth is planned as a single new service that issues identity. The shared auth library keeps only verifying tokens and checking roles; it does not import Better Auth.
- Other services verify Better Auth's JWTs through the existing JWT provider pointed at its JWKS endpoint. Only that service's wiring line changes.
- The existing MongoDB connector is reused for Better Auth's database; no separate auth connector package unless a second consumer appears.
- Only the auth service writes the user collection. Other services store the user id (the JWT subject) as a plain string.

## Watch out
- Not yet implemented or verified: whether the Mongoose connection's native client satisfies Better Auth's MongoDB adapter, and whether the JWT plugin can carry role claims.
- Keep Better Auth's collections out of other services' Mongoose index syncing (own database or prefix).

In the code:
- libs/auth/src/jwt-auth-provider.ts (createJwtAuthProvider with jwksUrl)
- connectors/mongodb-connector/src/mongodb-connector.ts (createMongoDBConnector returns a Mongoose Connection)
- services/todo-service/src/lib/create-app.ts:34 (currently createDevAuthProvider)
