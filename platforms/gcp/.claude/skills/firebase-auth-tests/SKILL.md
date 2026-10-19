---
name: firebase-auth-tests
description: "Write, audit, or debug Vitest tests for Firebase auth on GCP: platforms/gcp/auth-firebase's createFirebaseAdminAuthProvider (firebase-admin) and createFirebaseJwksAuthProvider (Google JWKS), or a service's Firebase owner resolution. Use when a test touches firebase-admin, Firebase ID tokens, or securetoken issuers; not for libs/auth's generic providers (library-adapter-tests) or handler tests with a fake AuthProvider (service-handler-tests)."
argument-hint: "Describe the Firebase auth behavior to test"
---

# Firebase auth tests

No test ever uses real Firebase credentials, a service account, or the network to Google. Run with
`pnpm nx test auth-firebase`.

## `firebase-admin` provider: hoist and mock the SDK

`vi.mock` is hoisted above imports, so the mock function it closes over must be hoisted too:

```ts
const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({ verifyIdToken }) }));

import { createFirebaseAdminAuthProvider } from "./firebase-admin-auth-provider";
```

`mockReset()` it in `beforeEach`. `resolveOwner` is an injected `vi.fn()`, never a repository. Assert:

- the principal is `{ claims: { ...owner, firebaseAuthID: uid }, id: uid, roles: [] }`;
- `verifyIdToken` is called with `(token, true)`: the revocation check is the reason to pick this provider;
- `resolveOwner` runs on every request with the request's logger;
- `resolveOwner` returning `null` throws `USER_UNAUTHENTICATED`;
- an SDK rejection propagates and `resolveOwner` is not called.

## JWKS provider: sign real tokens against a local JWKS

Don't mock `jose`. Generate an RS256 key pair with `jose`, serve its public JWK from a `node:http` server on
`127.0.0.1:0`, pass that URL as `jwksUrl`, and sign tokens with issuer `https://securetoken.google.com/<projectId>` and
audience `<projectId>`. Assert the uid becomes `id`, profile claims land in `claims`, and each of these rejects: another
project's `iss`/`aud`, an expired token, a key outside the JWKS, a missing `sub`, `alg: none`.

## Services

A service's own tests inject a fake `AuthProvider` (see `service-handler-tests`). Only owner-resolution code that reads
a `DecodedIdToken` builds one as a plain object literal cast to the type; it never calls Firebase.
