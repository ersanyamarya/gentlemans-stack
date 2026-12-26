# @gentlemans-stack/auth-firebase

Firebase Auth ID-token providers for `@gentlemans-stack/auth`'s `AuthProvider` contract. A GCP platform package: only
services and apps import it, never the core (see the `platforms` zone in [`.fallowrc.json`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/.fallowrc.json)).

Two providers, each behind its own subpath so a service loads only the SDK it uses. There is no root export.

| Import | Export | Use it when |
| --- | --- | --- |
| `@gentlemans-stack/auth-firebase/admin` | `createFirebaseAdminAuthProvider<TLogger, TOwner>({ resolveOwner })` | The service already runs `firebase-admin` and must cut off disabled or revoked accounts at once. |
| `@gentlemans-stack/auth-firebase/jwks` | `createFirebaseJwksAuthProvider({ projectId, jwksUrl? })`, `FIREBASE_JWKS_URL` | Verifying the token is enough and the service should not pull in `firebase-admin`. |

## Install

```bash
pnpm add @gentlemans-stack/auth-firebase @gentlemans-stack/app-errors
```

Required peer: `@gentlemans-stack/app-errors` ^1.2.0.
Optional peer `firebase-admin` ^14.7.0: needed only for the `/admin` subpath (`pnpm add firebase-admin`). The `/jwks` subpath does not need it.
Optional peer `@opentelemetry/api` is not declared by this package.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createFirebaseJwksAuthProvider } from "@gentlemans-stack/auth-firebase/jwks";

const auth = createFirebaseJwksAuthProvider({ projectId: "my-firebase-project" });

export const whoIs = async (idToken: string) => {
	const principal = await auth.verifyToken(idToken);
	return principal.id; // the Firebase uid
};
```

## API

- `./admin`: `createFirebaseAdminAuthProvider` (config: `FirebaseAdminAuthProviderConfig`), using `firebase-admin`.
- `./jwks`: `createFirebaseJwksAuthProvider` (config: `FirebaseJwksAuthProviderConfig`), without `firebase-admin`; `FIREBASE_JWKS_URL`.
- `./emulator`: `createFirebaseEmulatorAuthProvider({ projectId })`, for local development and tests only. Needs `NODE_ENV` and `FIREBASE_AUTH_EMULATOR_HOST` (see below).

## `admin`: `firebase-admin`, with revocation

```ts
createFirebaseAdminAuthProvider<TLogger, TOwner extends Record<string, unknown>>({
	resolveOwner: (token: DecodedIdToken, logger: TLogger) => Promise<TOwner | null>,
}): AuthProvider<{ logger: TLogger }, TOwner & { firebaseAuthID: string }>
```

- Calls `getAuth().verifyIdToken(token, true)`. `checkRevoked` also rejects disabled accounts, at the cost of one Firebase
  Auth API call per request.
- Then `resolveOwner(decodedToken, context.logger)` on every request, so role and plan changes apply without a new
  sign-in. The service owns this (lookup, first-request upsert from the token's profile). `null` →
  `USER_UNAUTHENTICATED` (`invalid_token`).
- Principal: `{ claims: { ...owner, firebaseAuthID: uid }, id: uid, roles: [] }`.
- Needs a default Firebase app: call `initializeApp(...)` from `firebase-admin/app` at service startup.

## `jwks`: no `firebase-admin`

```ts
createFirebaseJwksAuthProvider({ projectId, jwksUrl = FIREBASE_JWKS_URL }): {
	verifyToken: (token: string) => Promise<Principal<JwtProfileClaims>>;
}
```

- Wraps `createJwtAuthProvider` with Google's securetoken JWKS: RS256 signature, `iss` =
  `https://securetoken.google.com/<projectId>`, `aud` = `projectId`, `exp`, and a non-empty `sub` (the uid).
- Principal: `{ claims: { email?, name?, picture? }, id: uid, roles: [] }`. No owner lookup; wrap it or chain it if the
  service needs one.
- No revocation check: a disabled account keeps working until its ID token expires (up to an hour).
- `jwksUrl` is overridable for tests only.

## `emulator`: unsigned tokens, local only

```ts
createFirebaseEmulatorAuthProvider({ projectId }): {
	verifyToken: (token: string) => Promise<Principal<JwtProfileClaims>>;
}
```

**The emulator does not sign its tokens. Anyone who can reach the service can sign in as any user.**

- Creating the provider throws unless both are set:
  - `NODE_ENV` is exactly `development` or `test`. An unset or other value counts as production.
  - `FIREBASE_AUTH_EMULATOR_HOST` is set and not blank.
- It always throws when `K_SERVICE` is set, which Cloud Run does for every service.
- No option turns these checks off.
- It accepts only unsigned tokens (`alg: none`). A signed token means the app talks to live Firebase, so it is refused.
- `iss` and `aud` must match `projectId`, `exp` is required and must be in the future, and `sub` (the uid) must not be empty.
- Any project ID works, including a real one.
- A deployed service must never run with these settings.
- Do not write a default `NODE_ENV` into `process.env` in a product. That would make the check pass where it should refuse.
- `iam-service` keeps its own emulator setup and does not use this export.

## Testing

For contributors to the stack: `pnpm nx test auth-firebase`. The `admin` specs mock `firebase-admin/auth` with `vi.hoisted` + `vi.mock`; the `jwks`
specs sign real RS256 tokens against a local JWKS server. No real credentials. Guidance: the nested
[`firebase-auth-tests`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/platforms/gcp/.claude/skills/firebase-auth-tests) skill.
