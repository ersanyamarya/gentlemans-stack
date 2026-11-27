---
title: "Identity and tenancy live in one IAM service: Better Auth for login and global admin, our own tenant and membership data"
author: Sanyam
date: 2026-11-27
branch: main
cost: { minutes: 1, tokens: 15238 }
id: l-78ff3a1f
scope: repo
status: active
replaces: l-40bf0f19
src: agent
touches:
  - libs/auth/src/jwt-auth-provider.ts
  - connectors/mongodb-connector/src/mongodb-connector.ts
  - libs/server-setup/src/lib/service-server.ts
  - services/todo-service/src/lib/create-app.ts
---

## Decided
- One IAM service owns identity and access: Better Auth (login, sessions, JWT, JWKS), the admin plugin for the application-wide role, and our own tenants and memberships with per-tenant roles.
- Tenancy is handled in our application, not by Better Auth. A user can hold different roles in different tenants; those roles are checked against our own membership data per request, not read from the JWT.
- Better Auth uses the existing MongoDB connector. Only the IAM service writes its collections (user, session, account, verification) and ours (tenants, memberships). Other services store the user id (JWT subject) as a plain string.
- No models or Mongoose schemas for Better Auth's own collections. The IAM model package gets only a small public user profile shape for contract responses. If users must be read, use Better Auth's own API first, then a narrow read-only model used only inside the IAM service.
- Other services keep verifying the JWT with the existing JWT provider pointed at the IAM service's JWKS. A tenant-role middleware is added to the auth lib, taking an injected membership resolver. The resolver calls the IAM contract with a short cache; reading the collection directly is the fallback.
- Better Auth config: cookie prefix set to the app name, its own rate limiter with database storage and tighter per-path rules for sign-in and reset, email callbacks only log for now (never the token or URL).

## Tried and ruled out
- Better Auth's organization plugin: judged too limited for our workspace/team/tenant model.
- Putting all tenant roles in the JWT: stale after a role change or removal until the token expires.

## Watch out
- Better Auth's auth routes live under /api/auth/*, and the service server treats /api as the oRPC prefix. Register the Better Auth mount before the oRPC handler, or change its base path.
- /docs serves one OpenAPI spec; Better Auth's schema must be merged in or added as a second source, with its own reference page disabled.
- Not yet verified: whether the Mongoose connection's native client satisfies Better Auth's MongoDB adapter, the exact call that returns Better Auth's OpenAPI schema, and whether its limiter can wrap our rate-limit provider.

In the code:
- libs/auth/src/jwt-auth-provider.ts (createJwtAuthProvider with jwksUrl)
- connectors/mongodb-connector/src/mongodb-connector.ts (createMongoDBConnector returns a Mongoose Connection)
- libs/server-setup/src/lib/service-server.ts (/docs, /openapi.json, /api route list)
- services/todo-service/src/lib/create-app.ts:34 (currently createDevAuthProvider)
