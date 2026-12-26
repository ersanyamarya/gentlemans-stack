# auth

Bearer-token authentication behind one small contract, plus a role check. No vendor SDK: vendor providers (Firebase and
others) live in platform packages and implement `AuthProvider`.

## Install

```bash
pnpm add @gentlemans-stack/auth @gentlemans-stack/app-errors @orpc/server
```

Required peers: `@gentlemans-stack/app-errors` ^1.2.0 and `@orpc/server` ^1.17.4.
Optional peer `@opentelemetry/api` ^1.10.0: this package's source never imports it, so leave it out.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createAuthenticateMiddleware, createJwtAuthProvider, requireRole } from "@gentlemans-stack/auth";

const authProvider = createJwtAuthProvider({
	audience: "my-api",
	issuer: "https://issuer.example.com/",
	jwksUrl: "https://issuer.example.com/.well-known/jwks.json",
});
const authenticate = createAuthenticateMiddleware(authProvider);
// Attach to a procedure: publicImplementer.use(authenticate).use(requireRole("admin"))
```

## API

### Contract

```ts
type Principal<TClaims = Record<string, unknown>> = { claims: TClaims; id: string; roles: string[] };
type AuthRequest<TContext = unknown> = { context: TContext; procedure: unknown };
type AuthProvider<TContext = unknown, TClaims = Record<string, unknown>> = {
	verifyToken: (token: string, request: AuthRequest<TContext>) => Promise<Principal<TClaims> | undefined> | Principal<TClaims> | undefined;
};
```

A provider returns `undefined` when the token is not its kind (the next provider in a chain gets it) and throws when it
handles the token and rejects it. `claims` is whatever the service needs beyond `id` and `roles`, typed by the service.

### Exports

| Export | What it does |
| --- | --- |
| `authenticateRequest({ authProvider, context, procedure }): Promise<Principal<TClaims>>` | Reads `authorization: Bearer …`, or the whole `cookie` header when there is no bearer token (a browser), and verifies it. Neither → `USER_UNAUTHENTICATED` (`missing_token`); a token nobody claims or a plain provider error → `USER_UNAUTHENTICATED` (`invalid_token`, logged); an `AppError` from a provider passes through unchanged. Call it from a product's own middleware when it needs more than authentication (intent RBAC, say). |
| `createAuthenticateMiddleware<TContext, TClaims>(authProvider, { onFailure? })` | oRPC middleware: `authenticateRequest`, then `logger.setUser(principal.id)`, then `principal` on context. `onFailure` is called once per refused request, so a service can count them. Never authorizes. |
| `requireRole<TContext>(...roles)` | oRPC middleware: 401 without a principal, 403 (`insufficient_role`) unless the principal has one of `roles`. No roles = authenticated only. |
| `createAuthProviderChain<TContext, TClaims>(providers)` | Tries providers in order; the first principal wins, a throw stops the chain. |
| `createAccessTokenAuthProvider<TLogger, TId, TOwnerId, TScope, TIntent, TOwner>(config)` | Opaque personal access tokens (`<prefix>…`), see below. Returns `AuthProvider<AccessTokenRequestContext<TLogger>, TOwner & AccessTokenClaims<TScope>>`. |
| `createJwtAuthProvider({ secret \| jwksUrl, audience?, issuer?, rolesClaim? })` | Verifies a signed JWT with `jose`. `id` = `sub`, roles from `rolesClaim` (default `roles`), `claims` = `JwtProfileClaims` (`email`, `name`, `picture` when present as strings). |
| `createDevAuthProvider({ roles? })` | Trusts the token as the id, grants `roles` (default `["admin"]`), `claims: {}`. The generated default; never for production. |

Types: `AuthenticateContext`, `AuthenticateRequestContext`, `AuthenticateRequestParams`, `AuthenticateMiddleware`,
`AuthenticateMiddlewareOptions`,
`RequireRoleContext`, `RequireRoleMiddleware`, `AccessTokenAuthProviderConfig`, `AccessTokenClaims`, `AccessTokenLogger`,
`AccessTokenRateLimiter`, `AccessTokenRecord`, `AccessTokenRequestContext`, `RateLimitRule`, `JwtAuthProviderConfig`,
`JwtProfileClaims`, `DevAuthProviderConfig`.

`createJwtAuthProvider` and `createDevAuthProvider` are typed as a one-argument `verifyToken` that always returns a
principal, so a vendor provider can wrap them; both still fit any `AuthProvider` slot.

IAM sessions and workspace intent guards are in [`@gentlemans-stack/auth-iam`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/libs/auth-iam/README.md), so a project that does
not use IAM compiles neither.

## What a project's error model must contain

`requireRole` throws `USER_UNAUTHORIZED` with the cause `insufficient_role`, so every project's `UnauthorizedReason` (in its
own [`models/app-error-model`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/models/app-error-model)) must list it, or the kit stops compiling. `auth-iam` also needs `not_a_member`. A project adds
its own causes beside them, such as `insufficient_plan_tier`.

## Access tokens

The token is hashed (`hashToken`) and looked up (`findActiveByHash`); it is never sent to an identity provider. The order is.

1. `resolveIntent(procedure, logger)`: the intent the procedure needs, usually from its meta (throw when it has none).
2. Lookup: unknown, revoked or expired → `USER_UNAUTHENTICATED`.
3. Every `rateLimitRules` entry is checked against `context.rateLimiter`, keyed `accessToken:<id>:<windowMs>`. Over a limit →
   `RATE_LIMIT_EXCEEDED` and a `retry-after` header; a failing limiter store lets the request through (logged).
4. `isIntentAllowed(intent, scope)` false → `USER_UNAUTHORIZED`, before the owner is loaded.
5. `resolveOwner(ownerId)`: `null` rejects (`USER_UNAUTHENTICATED`); return `{}` to accept an owner with nothing to add.
6. `touchLastUsed`: a failure is logged, the request still succeeds.

The principal is `{ id: String(ownerId), roles: [], claims: { ...owner, accessTokenId, accessTokenScope } }`.

## Usage

```ts
const authProvider = createAuthProviderChain<RequestContext>([
	createAccessTokenAuthProvider({ findActiveByHash, hashToken, isIntentAllowed, prefix: "pat_", rateLimitRules, resolveIntent, resolveOwner, touchLastUsed }),
	createJwtAuthProvider({ audience, issuer, jwksUrl }),
]);
const authenticate = createAuthenticateMiddleware<RequestContext>(authProvider);
const protectedImplementer = publicImplementer.use(authenticate).use(requireRole("admin"));
```

The chain's `TClaims` must fit every provider's claims (here the default `Record<string, unknown>`); pass a union or a
wider type when providers differ. Roles-to-intents policy and anything product-specific (teams, workspaces, plan limits) stay in the product's own middleware.

## Tests

Specs sit next to each source file.

## Commands

For contributors to the stack:

```bash
pnpm nx run auth:typecheck   # type-check the package
pnpm nx run auth:test        # run the Vitest suite
```
