# iam-service

Generated Hono/oRPC service that includes health, Scalar docs, OpenAPI, RPC, and REST transports, an in-process session middleware (Better Auth `getSession`, cookie or bearer), and the workspace procedures (workspaces, members, roles, invitations).

## API

| Route | Description |
| --- | --- |
| `/` | Health check (the `healthRoute` default). |
| `/docs` | Interactive API reference (Scalar). |
| `/openapi.json` | Generated OpenAPI 3.1 spec, including the Better Auth endpoints under `/auth/...`. |
| `/api/*` | REST-style oRPC endpoints. |
| `/rpc/*` | oRPC endpoints for typed TypeScript clients. |
| `/api/auth/*` | Better Auth endpoints. |

### Workspace procedures

Served at `/api/...` (REST) and `/rpc/...` (oRPC). Every call needs a session: cookie or `Authorization: Bearer`. The
session is read from the database on each call, so a ban or revocation applies immediately (the cookie cache is bypassed).
`workspaceId` is part of every workspace-scoped input; the intent guard looks up the caller's role in it.

| Procedure | REST | Intent |
| --- | --- | --- |
| `workspaces.create` | `POST /workspaces` | sign-in only |
| `workspaces.listMine` | `GET /workspaces` | sign-in only |
| `workspaces.get` | `GET /workspaces/{workspaceId}` | `member:list` |
| `workspaces.update` | `PATCH /workspaces/{workspaceId}` | `workspace:update` |
| `workspaces.delete` | `DELETE /workspaces/{workspaceId}` | `workspace:delete` |
| `workspaces.transferOwner` | `POST /workspaces/{workspaceId}/transfer-owner` | `workspace:transferOwner` |
| `audit.list` | `GET /workspaces/{workspaceId}/audit` | `audit:read` (owner, admin); filters `action`, `actorId`, cursor paging; leaves out `ip`, `spanId` and `traceId`; reads are not audited |
| `members.list` | `GET /workspaces/{workspaceId}/members` | `member:list`; each member carries `name` and `email`, looked up through Better Auth's internal adapter |
| `members.setRole` | `PATCH /workspaces/{workspaceId}/members/{userId}` | `member:setRole` |
| `members.remove` | `DELETE /workspaces/{workspaceId}/members/{userId}` | `member:remove` |
| `invitations.create` | `POST /workspaces/{workspaceId}/invitations` | `member:invite` |
| `invitations.list` | `GET /workspaces/{workspaceId}/invitations` | `member:invite` |
| `invitations.revoke` | `DELETE /workspaces/{workspaceId}/invitations/{invitationId}` | `member:invite` |
| `invitations.accept` | `POST /invitations/accept` | sign-in only |
| `invitations.listMine` | `GET /invitations/mine` | sign-in only |
| `invitations.acceptMine` | `POST /invitations/{invitationId}/accept` | sign-in only |
| `account.getDeletion` | `GET /account/deletion` | sign-in only; what deleting the account would do to each workspace |
| `account.requestDeletion` | `POST /account/deletion` | sign-in only, and a fresh one; not while impersonating |
| `account.restore` | `POST /account/restore` | public; the restore token is the proof |
| `account.revokeAppleAccess` | `POST /account/deletion/apple-access` | public; the restore token is the proof |

Rules enforced on the server: the creator is the only owner; `setRole` never grants `owner` (use `transferOwner`); an
admin cannot change or remove an owner; the last owner cannot be demoted or removed (409 `last_owner`, checked in the same
database update); a non-member gets 403 `not_a_member`, the same for a workspace that does not exist.

Invitations (`src/lib/handlers/invitations.ts`): `create` makes a token of 32 random bytes (`node:crypto`, base64url),
stores only its SHA-256 hash with `expiresAt` 7 days ahead, and returns the token once; nothing logs it. `accept` takes the
token in the body (never the path, which reaches the request log), hashes it and passes the session user's id and email to
`acceptInvitation`, which joins the workspace and marks the invite used in one transaction. Refusals: unknown token 404,
another email 403 `email_mismatch`, an address that is not verified 403 `email_unverified` (`listMine` returns nothing until it is
verified), 409 `invite_expired`, `invite_used` (used or revoked) or `already_member`. The
`rateLimit` metas on `workspaces.create`, `invitations.create`, `invitations.accept` and `invitations.acceptMine` are enforced
per client IP by `createClientIpRateLimitMiddleware` (`@gentlemans-stack/server-setup/client-ip-rate-limit`), the first
middleware of every procedure, so a refused call still counts; the answer is `429 RATE_LIMIT_EXCEEDED` with `Retry-After`.
Deleting a workspace also deletes its invites.

### Audit events

Every procedure with an `audit` meta is recorded by `createAuditMiddleware` (`audit-domain`), which runs
before the intent guard so a refused attempt gets a `denied` row and a thrown error a `failed` one. Role changes, removals
and accepted invites are written inside the change's own transaction (the `audit` hook of `workspace-domain`), so the row
and the change commit or roll back together. Account events (sign-in, password change, two-factor, passkey, session
revoke, account delete and restore, and the start and end of impersonation) come from a Better Auth `hooks.after` in `src/lib/account-audit.ts`; they have no workspace and are
not in the workspace feed. Not audited: `workspace.create`, `transferOwner`, workspace delete and password reset. Rows keep `traceId` and
`spanId` for operators; `audit.list` does not return them.

## Better Auth

Better Auth 1.7.x is mounted at `/api/auth/*` through the `mounts` option of `serviceServerApp` (see [libs/server-setup](../../libs/server-setup/README.md#mounts)).

- Plugins: `admin`, `bearer`, `openAPI`, `passkey` and `twoFactor`. The `openAPI` plugin's own reference page is disabled; its endpoints appear on `/docs` under `/auth/...`.
- Sign-up and sign-in with email and password are enabled.
- Sessions are Better Auth's database sessions, carried by the session cookie. The `bearer` plugin returns a `set-auth-token` header, so non-browser clients can send `Authorization: Bearer`.
- Sessions and revocation: with the cookie cache on, a browser request stays valid for up to `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` after the session is revoked; a bearer request is checked against the database every time and is rejected at once.
- Same-site: the browser sends the session cookie only to hosts on the same site as the IAM service (same registrable domain, or one reverse proxy; `localhost` ports count as one site).
- Rate limits are Better Auth's own, stored in the database, per client IP and per minute (`customRules` in `src/lib/auth.ts`, plus the sign-in method's own in `src/lib/sign-in/better-auth/method.ts`):
  - 3: password reset (request and reset).
  - 5: email sign-in, `change-password`, `admin/set-user-password` and the two-factor code check. Sign-up 5 and account
    deletion 3 by default (both configurable).
  - 10: each step of the browser handoff, when it is on, and `admin/create-user`, `admin/ban-user`, `admin/remove-user` and `admin/impersonate-user`.
  - No limit per address: `get-session`. The web app's server and other services ask for many people from one address, so it is
    limited per session instead (300 a minute, `src/lib/session-check-limit.ts`). A 429 never means signed out.

  oRPC procedures use `libs/rate-limit`.
- Roles: `admin` plugin, default role `user`, admin role `admin` (application-wide). Per-tenant workspace roles exist via `workspace-model`. Sign-up never grants a role. Seed the first admin as an operator (for example `auth.api.createUser({ body: { role: "admin", ... } })` from a one-off script, or set `role` on the user document); there is no env-based promotion, because an unverified sign-up with a known address could claim it. An admin cannot ban or remove themselves (Better Auth refuses, `YOU_CANNOT_BAN_YOURSELF` / `YOU_CANNOT_REMOVE_YOURSELF`) or change their own role through `admin/set-role` or `admin/update-user` (a `hooks.before` guard in `src/lib/auth.ts`, 400 `CANNOT_CHANGE_OWN_ROLE`).
- Start-up checks: the service refuses to start when `BETTER_AUTH_SECRETS` or `BETTER_AUTH_TRUSTED_ORIGINS` is set (Better Auth would use them over the `IAM_SERVICE_` settings), a trusted origin is not an exact `http` or `https` origin, the cookie cache is not 1 to 300 seconds, or a session is not 1 to 365 days.
- Production guards: unless `NODE_ENV` is `development` or `test`, so also when it is unset, startup fails when `IAM_SERVICE_BASE_URL` is not https, the secret is the example value, or a sign-up or account deletion limit is above its default (5 and 3). The request log skips `/api/auth/verify-email` and `/api/auth/reset-password/**`, whose URL carries the reset token.
- The shared `gentlemans_stack` database user can read Better Auth's collections. In production give iam-service its own user or database.
- `invitations.create` also mails the link to copy (`<IAM_SERVICE_WEB_APP_URL>/dashboard/invite#token=<token>`) to the invited
  address, through the same queue and limit. With mail turned off it is skipped. The service never logs the token.
- Password reset and verification mails are sent over SMTP with `@gentlemans-stack/email` (`src/lib/sign-in/better-auth/email/`). Sign-up sends the verification mail; signing in does not require a verified address, but accepting an invite does, so invites need working mail. A reset signs the user out everywhere. Links open the web app with the token in the URL fragment, and the token, address and link are never logged.
- Mails are queued in Redis and sent by a worker in this process, so neither the timing of a response nor its answer shows that an account exists. A failed send is tried 5 times, waiting 30 seconds and then twice as long each time; after the last try it is one error line. While Redis is down a mail is sent once, directly, without retries. A mail whose link has expired is dropped. One address gets at most 3 mails of each kind per 15 minutes; more are skipped.
- On Cloud Run the send runs after the response, so iam-service needs instance-based billing (`--no-cpu-throttling`) there.
  `cloud-run.config.sh` sets it; see [the Cloud Run guide](../../platforms/gcp/cloud-run/README.md#the-three-services-of-the-stack).
- Better Auth writes its collections (`user`, `session`, `account` and `verification`) into the shared `gentlemans-stack` database, next to the service's own. Only this service writes them.
- The adapter receives both `client` and `db` (`mongodbAdapter(db, { client })`), so Better Auth's multi-document writes run in transactions. This requires a replica set in every environment: local infra runs one (see [LOCAL_INFRA](../../LOCAL_INFRA/README.md#replica-set)), and production must be a replica set or Atlas.

### Deleting an account

`POST /api/auth/delete-user`, which `todo-ui` uses, erases the account the way [Account deletion](#account-deletion) describes. It
answers 409 `NEW_OWNER_REQUIRED`, 403 `IMPERSONATING`, or 503 `ACCOUNT_DELETION_UNFINISHED` when the account is blocked but the daily
purge has to finish. With a restore period the route is off (404); use `account.requestDeletion`, for which a session counts as
fresh for 10 minutes. `todo-ui` has no screen for restoring yet. Apple access is revoked with the token Better Auth stored; a
sign-in with an Apple ID token alone stores none, so `appleAccess` stays `pending`.

### Sign-in with Google, Apple, GitHub and Discord

A provider is on when all its settings are set. Google and Apple refuse half a set at startup; GitHub and Discord stay off.

- An app that gets an ID token from Google or Apple posts it to `POST /api/auth/sign-in/social`. iam-service accepts one made for
  any id in `IAM_SERVICE_GOOGLE_CLIENT_IDS` or `IAM_SERVICE_APPLE_CLIENT_IDS`. The browser uses the first id in each list, so put
  Google's web client and Apple's Services ID first.
- Every other sign-in from an app goes through the browser (next section). A website uses Better Auth's own redirect.
- Apple takes a signed token as its client secret. The service signs a new one from the key for each request, valid for 5 minutes,
  so nothing has to be renewed.
- A sign-in joins an existing account only when the address is the same and verified by both the provider and the account.
  Otherwise the answer is `account_not_linked`. Apple's private relay address is another address, so it makes a separate account.
  A signed-in person can link a provider with the same address. Two accounts are never merged.
- A provider sign-in does not ask for the second factor of a two-factor account. That is how Better Auth works, on the website too.

### Sign-in through the browser for an app

`src/lib/sign-in/better-auth/browser-handoff.ts` exists only when `IAM_SERVICE_APP_RETURN_ADDRESSES` lists an address.

1. The app makes a random secret of 32 bytes or more and keeps it (the web build in `sessionStorage`). It opens this address in the
   browser: `/api/auth/browser-handoff/start?provider=github&challenge=<hash>&returnTo=<address>`. `challenge` is the secret's
   SHA-256 hash as base64url without padding, and `returnTo` is exactly one of the listed addresses.
2. The person signs in. The browser returns to `<address>#code=<code>`, or to `<address>#error=<reason>`: `access_denied` when they
   cancelled, `state_mismatch` when they took longer than 5 minutes, `account_not_linked` or `BANNED_USER`. After 10 minutes the
   sign-in is forgotten and the browser stays on an error page of iam-service.
3. Within a minute the app posts `{ "code", "secret" }` to `/api/auth/browser-handoff/exchange` and gets `{ token, user }`. The
   token is also in the `set-auth-token` header. A code that is not valid gives `401 INVALID_HANDOFF`, and the person has to start again.

| Threat | What stops it |
| --- | --- |
| Another app claims the same scheme and reads the code | The code needs the secret, which never leaves the app. A wrong secret uses the code up. |
| Another app claims the scheme and starts a sign-in of its own | Nothing, with an app's own scheme. Use an `https` address the system ties to your app (App Links, Universal Links). |
| Someone sends a person a code of their own account, to sign them in to it | The app holds no secret for that code, so the exchange fails. The exchange sets no cookie. |
| Someone sends a person the provider's answer to a sign-in they started | Better Auth's state cookie: it is not that browser's sign-in. |
| The browser is sent to another site | `returnTo` must equal a listed address, and is checked before anything else. |
| A code is used again, or later | It works once, for a minute, and is stored only as a hash. |
| A code or token ends up in a log, or in the browser | The code comes after `#`, which no server receives. The request log and traces leave out query strings and bodies. The browser gets no session cookie. |

Each step accepts 10 calls a minute per client IP. A proxy in front of the service may log full addresses. It then sees the
provider's code and state, which are useless without the browser's cookie and the provider's secret, but not the handoff code.

### Setting up the providers

`https://auth.example.com` stands for `IAM_SERVICE_BASE_URL`, and `com.example.app` for your app's id. Checked against the
providers' documentation on 2026-12-31.

Google, in the [Google Auth Platform](https://console.cloud.google.com/auth/clients):

1. Choose a project and register the app when asked. While its publishing status is Testing, add yourself under Audience, Test users.
2. Create a client of type Web application, with the redirect URI `https://auth.example.com/api/auth/callback/google`. Copy the
   client id and the secret at once: Google shows the secret only then.
3. Create a client of type iOS with the bundle id `com.example.app`. Copy its id.
4. Create a client of type Android with the package name and the SHA-1 of the signing certificate:
   `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey` (password `android`). Its id goes nowhere, but
   sign-in on Android fails without it. A release build needs another one, with the SHA-1 of its own key.
5. Set `IAM_SERVICE_GOOGLE_CLIENT_IDS=<web id>,<iOS id>` and `IAM_SERVICE_GOOGLE_CLIENT_SECRET=<web secret>`. In the app the web id is
   the `serverClientId`, and the iOS id is the `clientId`.

Apple, in [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources) (needs the paid developer program):

1. Under Identifiers, open or add the App ID `com.example.app` and turn on Sign in with Apple.
2. Add a Services ID, for example `com.example.app.web`. Open it, turn on Sign in with Apple and choose Configure: the App ID from
   step 1 as the primary one, the domain `auth.example.com` and the return URL `https://auth.example.com/api/auth/callback/apple`.
   Apple refuses `localhost` and `http`.
3. Under Keys, add a key with Sign in with Apple for that App ID. Download the `.p8` file (only possible once) and copy the Key ID.
4. Copy the Team ID from the account's membership details.
5. Set `IAM_SERVICE_APPLE_CLIENT_IDS=com.example.app.web,com.example.app`, `IAM_SERVICE_APPLE_TEAM_ID`, `IAM_SERVICE_APPLE_KEY_ID` and
   `IAM_SERVICE_APPLE_PRIVATE_KEY`, the text of the `.p8` file on one line with `\n` for each line break. Never commit the file.

GitHub, in [Developer settings, OAuth Apps](https://github.com/settings/developers) (an OAuth app, not a GitHub App):

1. Choose New OAuth app. The homepage is your website, and the authorization callback URL is
   `https://auth.example.com/api/auth/callback/github`.
2. Generate a client secret. Set `IAM_SERVICE_GITHUB_CLIENT_ID` and `IAM_SERVICE_GITHUB_CLIENT_SECRET`.

The browser also needs the app's address, for example `IAM_SERVICE_APP_RETURN_ADDRESSES=com.example.app:/sign-in`. The app registers
the scheme `com.example.app`. Write an address as a URL parser gives it back: `https://app.example.com/` with the slash.

### Reaching a local service from a phone

A phone cannot open `localhost`, and Apple needs https, so give the local service a public https address with a tunnel. ngrok's free
plan keeps the same address between runs, so the provider settings stay valid. It needs an account.

1. Run `ngrok http 33001` and copy the `https://<name>.ngrok-free.app` address.
2. Set `IAM_SERVICE_BASE_URL` and `IAM_SERVICE_API_ADDRESS` to it, without a slash at the end. Set `IAM_SERVICE_EMAIL_ENABLED=false`
   to do without mail, and use the address wherever this page says `https://auth.example.com`.
3. Start the service with `NODE_ENV=development` and point the app at the same address.
4. ngrok's free plan shows a warning page before the first page in a browser. Choose Visit Site.

Anyone who has the address can reach the service while the tunnel runs, so stop it afterwards.

## Firebase sign-in

`src/lib/sign-in/index.ts` names the active sign-in method: `./better-auth`, or `./firebase` in a project created with
`init-project --identity=firebase`. The Firebase code is in `src/lib/sign-in/firebase/`. It uses
`better-auth-firebase-auth` 2.2.4 and `firebase-admin`. Both are pinned in the catalog of `pnpm-workspace.yaml`. The plugin's
risk and fallback are in [stack-backend](../../docs/stack-backend.md#firebase-sign-in).

### Project and credentials

1. Set `IAM_SERVICE_FIREBASE_PROJECT_ID` to the Firebase project id. It is required only when Firebase is the active method.
2. Outside Google Cloud, set `GOOGLE_APPLICATION_CREDENTIALS` to the path of a service account key file. `firebase-admin` reads it
   through Google's application default credentials. Keep the key file out of the repository.
3. Give that service account the `firebaseauth.users.get`, `firebaseauth.users.update` and `firebaseauth.users.delete`
   permissions in the project. Sign-in checks revocation and calls `getUser`; deleting an account ends the person's Firebase
   sessions and later deletes the Firebase user. Grant a role that includes the permissions.

### Emulator

1. Run `pnpm infra:firebase`. It starts Auth on `127.0.0.1:9099`, the emulator web page on port 4000, and uses the project
   `demo-gentlemans-stack`.
2. Set `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` before you run the service or its specs.

The emulator accepts unsigned tokens, and the service logs a warning when it starts with the variable set. The service refuses
to start with it when `NODE_ENV=production`. Another project's emulator on ports 9099 or 4000 clashes with this one.

The specs are `__tests__/firebase-sign-in.spec.ts` and `__tests__/firebase-app.spec.ts`. They are skipped, with a warning, when the
variable is not set or no emulator answers on it. CI does not set it, so CI does not run them yet. Run them with
`pnpm nx run iam-service:test`.

### Who can sign in

- Only a Firebase ID token from the `password` (email), `google.com` or `apple.com` provider, with a verified email, becomes a
  session. Other tokens are refused.
- Email sign-in is `POST /api/auth/firebase-auth/sign-in-with-email`. Google and Apple sign-in are both
  `POST /api/auth/firebase-auth/sign-in-with-google`.
- Each endpoint accepts 10 sign-ins a minute per client IP.
- Better Auth's own sign-up, password, password reset, email change, verification, social link and account deletion routes are
  off. Firebase sends the verification and reset mails.

### First admin

1. Sign in once through the app. This creates the person's `user` document with role `user`. Sign-up never grants a role.
2. Set `role` to `admin` on that document in the `user` collection. Use the database named by
   `IAM_SERVICE_AUTH_DATABASE_NAME`, or the shared database when it is unset.

### Blocking a person

1. Ban the person in Better Auth as an admin: `POST /api/auth/admin/ban-user`. The ban deletes their sessions and refuses new ones.
   Ban first. Disabling the user in Firebase only stops their next sign-in.
2. Optional: disable the user in Firebase too.

How fast the ban takes effect: workspace calls and bearer requests read the session from the database on each call, so the ban
applies at once. A browser cookie session can stay valid for up to `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS`, 300 by default.
todo-service keeps its answer about a session for up to 60 seconds (`TODO_SERVICE_IAM_SESSION_CACHE_TTL_MS`).

### Deleting a person

People delete their own account in the app; see [Account deletion](#account-deletion). Do not delete the user in the Firebase
console: the Better Auth user stays, and the next person who gets that email address and signs in is linked to the old account.
`POST /api/auth/admin/remove-user` removes only the sign-in data, not the workspaces or the name in the audit feed.

- **Fresh sign-in:** the app asks the person to sign in again and sends the new ID token as `idToken`. Its `auth_time` may be at most
  5 minutes old.
- **Apple:** Firebase keeps no Apple token, so the app must send one from that new Apple sign-in as
  `appleToken: { type: "authorization_code" | "access_token", value }`. The service passes it to Firebase's
  `accounts:revokeToken`. This needs `IAM_SERVICE_FIREBASE_API_KEY`, a key without an app restriction, and the Services ID and OAuth
  code flow section of the Apple provider filled in in the Firebase console. Without them `appleAccess` stays `pending`.
  The emulator cannot revoke, and no run against Apple itself has been done yet.

### What a password reset does

Firebase sends the reset mail and changes the password. Firebase then moves the user's `tokensValidAfterTime`. At that person's
next sign-in, iam-service ends the sessions created before that time. The new session is not ended. Until the person signs in
again, their old sessions stay valid. Password changes and resets made in Firebase are not in the audit feed.

### Sign-in refused with 409

A sign-in gets 409 `EMAIL_IN_USE` when a new Firebase user would be linked to an existing person by email, and that person's
earlier Firebase account now has another address. The check compares the earlier account's current address with the token's
address. The code has no operator action that clears this. `POST /api/auth/unlink-account` is off. The link is the `account`
row with `providerId` `firebase` and `accountId` set to the earlier Firebase uid.

### Updating the plugin

1. Change the `better-auth-firebase-auth` version in `pnpm-workspace.yaml` by hand. It is pinned to `2.2.4`.
2. Read the source diff between the old and new versions.
3. Run the emulator specs (see Emulator).
4. Do the same when `better-auth` changes its minor version, because the plugin uses Better Auth's internals.

If the plugin is abandoned or breaks, replace it with a small Better Auth plugin of our own. Keep the same paths,
`/firebase-auth/sign-in-with-email` and `/firebase-auth/sign-in-with-google`, and the same `account` rows (`providerId`
`firebase`, `accountId` the Firebase uid). The app and the data then stay the same.

## Account deletion

The flow is in `src/lib/account-deletion.ts`, the same for both sign-in methods; what a method does itself is in its
`sign-in/<method>/accounts.ts`. Deleting blocks the account at once and erases it later. Each step can run again after a crash.

1. **Ask.** `account.getDeletion` lists the person's workspaces. A workspace nobody else is in is `deleted`, one with another
   owner is `left`, and one whose only owner is this person while others are in it is `new_owner_required`. Name that owner with
   `workspaces.transferOwner` first, or the deletion is refused with 409 `new_owner_required` and changes nothing.
2. **Block.** `account.requestDeletion` needs a fresh sign-in (403 `fresh_sign_in_required`) and refuses an admin who acts as the
   person (403 `impersonating`). It takes the person out of shared workspaces, suspends the open invites of their own, revokes
   Apple access and ends every session. From then on sign-in answers 403 with `code: "ACCOUNT_DELETED"`, `deletedAt`, `purgeAt`,
   `appleAccess` and, while the account can come back, a `restoreToken` that works for 15 minutes.
3. **Restore.** `account.restore` takes that token and puts back workspaces, roles and invites. The person then signs in again.
   Workspaces deleted meanwhile are named in `missingWorkspaces`. Too late is 409 `account_not_restorable`.
4. **Apple.** `appleAccess` is `not_needed`, `revoked` or `pending`. After `pending` the app can send a new Apple token to
   `account.revokeAppleAccess`.
5. **Purge.** `purge-accounts` erases what is due: the sign-in provider's user, the person's own workspaces and their invites,
   invites to their address, stored idempotency answers and the Better Auth user. Audit rows stay without name, address, IP and user
   agent. If revoking Apple access throws, the purge waits up to 3 days and then erases anyway.

With Firebase sign-in, [todo-site](../../apps/todo-site/README.md) has web pages for steps 1 to 3; add its origin to
`IAM_SERVICE_TRUSTED_ORIGINS`.

`IAM_SERVICE_ACCOUNT_RESTORE_DAYS` sets the restore period. With `0` the account is erased within the request.

### The daily purge

**Schedule `purge-accounts` once a day in every deployment**, also with a restore period of 0, where it finishes what a crash left
behind. Without it, deleted accounts stay stored. Nothing in this repository schedules it.

- In the image, start Node with `purge-accounts.js --apply` instead of `main.js`, with the service's own settings and secrets.
- Without `--apply` it only logs how many accounts are due. It exits with 1 when an account failed; the next run tries it again.
- This service erases only its own data. A service with data per workspace or person, such as todo-service, needs its own purge,
  run after this one.

#### On Cloud Run

A Cloud Run job runs the purge, and Cloud Scheduler starts it. The job gets the same image, settings and secrets as the
`iam-service-migrate` job that the [deploy script](../../platforms/gcp/cloud-run/README.md) creates. **These commands are
untested**: this repository has no real deploy.

Run them from the repository root in `bash`, with the variables `cloud-run.config.sh` needs for a deploy, and `PROJECT_ID`,
`REGION`, `REPOSITORY` and `IMAGE_TAG` (the tag you deployed):

```bash
source services/iam-service/cloud-run.config.sh
join_by() { local IFS=; local out="$2" sep="$1"; shift 2; for value in "$@"; do out+="$sep$value"; done; printf '%s' "$out"; }
gcloud run jobs deploy iam-service-purge-accounts \
  --project="$PROJECT_ID" --region="$REGION" \
  --image="$REGION-docker.pkg.dev/$PROJECT_ID/$REPOSITORY/iam-service:$IMAGE_TAG" \
  --service-account="iam-service-runtime@$PROJECT_ID.iam.gserviceaccount.com" \
  --command=node --args=purge-accounts.js,--apply \
  --set-env-vars="^##^$(join_by "##" "${SERVICE_ENV_VARS[@]}")" \
  --set-secrets="$(join_by , "${SERVICE_SECRET_REFS[@]}")" \
  --max-retries=0
```

The job keeps the image it was given, so run this again after each deploy.

Schedule it once. `SCHEDULER_SA` is a service account you create for Cloud Scheduler, and the Cloud Scheduler API must be on:

```bash
gcloud run jobs add-iam-policy-binding iam-service-purge-accounts \
  --project="$PROJECT_ID" --region="$REGION" \
  --member="serviceAccount:$SCHEDULER_SA" --role=roles/run.invoker
gcloud scheduler jobs create http iam-service-purge-accounts \
  --project="$PROJECT_ID" --location="$REGION" --schedule="0 3 * * *" --http-method=POST \
  --uri="https://run.googleapis.com/v2/projects/$PROJECT_ID/locations/$REGION/jobs/iam-service-purge-accounts:run" \
  --oauth-service-account-email="$SCHEDULER_SA"
```

Do the same for todo-service: a job `todo-service-purge-todos` with its own image, settings and service account and
`--args=purge-todos.js,--apply`, scheduled later (for example `0 4 * * *`) so that it runs after this one.

## Run locally

Run `pnpm infra:up`, then the `serve` target with the variables from Configuration set in the root `.env`.

`workspaces.create` and `workspaces.update` accept an `Idempotency-Key` header. The keys are in MongoDB, saved in the same
transaction as the write, so MongoDB must be a replica set.

## Complete the service

1. Generate a contract under `contracts/<name>-contracts`, add it with the generator's `--contracts` option, and implement its procedures in `src/lib/create-app.ts` and, if needed, generate a domain in `domains/<name>-domain`.
2. Add the contract's router in `src/lib/create-app.ts` next to `createWorkspaceRouter` (see `src/lib/handlers/`): the session middleware authenticates, `createRequireIntent` checks the procedure's declared intent.
3. Register only this service's shared OpenAPI schemas in `src/lib/openapi-schemas.ts`.

## Configuration

Add these values to the repository root `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGO_URI` | required | The MongoDB URI shared by every service (the `gentlemans-stack` database). The local value is the top of `.env.example`. |
| `IAM_SERVICE_AUTH_SECRET` | required, at least 32 characters | Signing secret for session cookies. Env only; never logged. |
| `IAM_SERVICE_BASE_URL` | `http://localhost:33001` | Public origin of the auth endpoints. |
| `IAM_SERVICE_TRUSTED_ORIGINS` | `http://localhost:4200` | Comma-separated browser origins allowed to call the auth endpoints. |
| `IAM_SERVICE_APP_NAME` | `gentlemans-stack-iam-service` | Prefix of every auth cookie, for example `gentlemans-stack-iam-service.session_token`. |
| `IAM_SERVICE_AUTH_DATABASE_NAME` | unset (the shared database) | Database that holds Better Auth's collections (`user`, `session`, `account`, `verification`, two-factor, passkey). Set it in production and give the other services a Mongo user with no access to it, so they cannot read password hashes. |
| `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` | `300` | How long a browser request trusts the signed session cookie before the database is read again. |
| `IAM_SERVICE_SESSION_EXPIRES_DAYS` | `7` | Session lifetime. |
| `IAM_SERVICE_ACCOUNT_RESTORE_DAYS` | `30` with Firebase sign-in, `0` with Better Auth | Days in which a deleted account can be restored, 0 to 30. `0` erases at once (see [Account deletion](#account-deletion)). |
| `IAM_SERVICE_DELETE_USER_RATE_LIMIT` | `3` | Account deletions per client IP per minute. Only the e2e run raises it, so it can delete the users it created (`apps/todo-ui/playwright.config.ts`). |
| `IAM_SERVICE_SIGN_UP_RATE_LIMIT` | `5` | Sign-ups per client IP per minute. Only the e2e run raises it (`apps/todo-ui/playwright.config.ts`). |
| `IAM_SERVICE_COOKIE_DOMAIN` | unset | Parent domain (for example `example.com`) that makes sibling subdomains share the session. Unset for a single host. |
| `IAM_SERVICE_CLIENT_IP_HEADER` | unset (`x-forwarded-for`) | Header the client IP is read from for rate limits. Name only a header your proxy overwrites; behind none, clients can spoof it and dodge the limits. |
| `IAM_SERVICE_TRUSTED_PROXIES` | unset | Comma-separated proxy IPs or CIDRs that append to the header. The client is the last entry that is not one of them. Without it, a request with several entries has no known client and shares one limit with every other such request. |
| `IAM_SERVICE_PASSKEY_RP_ID` | unset (the host of `IAM_SERVICE_BASE_URL`) | Relying-party ID for passkeys: the registrable domain the web app runs on (`example.com`). It cannot change later without invalidating passkeys. |
| `IAM_SERVICE_GITHUB_CLIENT_ID`, `IAM_SERVICE_GITHUB_CLIENT_SECRET` | unset | A GitHub OAuth app, for signing in and for linking in the account. Both or neither; unset keeps GitHub off. |
| `IAM_SERVICE_DISCORD_CLIENT_ID`, `IAM_SERVICE_DISCORD_CLIENT_SECRET` | unset | A Discord OAuth app, same rule. |
| `IAM_SERVICE_GOOGLE_CLIENT_IDS`, `IAM_SERVICE_GOOGLE_CLIENT_SECRET` | unset | Google sign-in: comma-separated client ids, the web client first, and the web client's secret. All or none. |
| `IAM_SERVICE_APPLE_CLIENT_IDS`, `IAM_SERVICE_APPLE_TEAM_ID`, `IAM_SERVICE_APPLE_KEY_ID`, `IAM_SERVICE_APPLE_PRIVATE_KEY` | unset | Apple sign-in: comma-separated ids, the Services ID first and then the app's bundle id, and the key that signs the client secret (the `.p8` text; `\n` for line breaks works). All or none. |
| `IAM_SERVICE_APP_RETURN_ADDRESSES` | unset | Comma-separated exact addresses a browser sign-in may hand an app back to, such as `com.example.app:/sign-in`. Unset turns the browser handoff off. No `http` in production. |
| `IAM_SERVICE_EMAIL_ENABLED` | `true` | `false` skips every account mail, so no Redis or mail server is needed. Startup fails with `false` in production. |
| `IAM_SERVICE_REDIS_URI` | required while mail is on | Redis for the mail queue. The user needs `+info`, and Redis must not evict keys (`maxmemory-policy noeviction`). |
| `IAM_SERVICE_WEB_APP_URL` | `http://localhost:4200` | The web app that mail links open. Must be https in production. |
| `IAM_SERVICE_SMTP_HOST`, `IAM_SERVICE_SMTP_PORT` | `localhost`, `1025` | The SMTP server. The defaults are the local Mailpit. Port 465 uses TLS from the start. |
| `IAM_SERVICE_SMTP_USER`, `IAM_SERVICE_SMTP_PASSWORD` | unset | SMTP login. Both or neither. |
| `IAM_SERVICE_EMAIL_FROM` | `Gentleman's Stack <no-reply@localhost>` | Sender of every mail. |
| `IAM_SERVICE_IDEMPOTENCY_TTL_MS` | 30 days, and no less | How long the answer to a `create` or `update` with an `Idempotency-Key` is kept. |
| `IAM_SERVICE_API_ADDRESS` | required | Externally advertised service address. |
| `IAM_SERVICE_API_HOST` | `0.0.0.0` | Listener host. |
| `IAM_SERVICE_API_PORT` | `33001` | Listener port. |
| `IAM_SERVICE_FIREBASE_PROJECT_ID` | required only with Firebase sign-in | Firebase project id. Read only when Firebase is the active sign-in method (see [Firebase sign-in](#firebase-sign-in)). |
| `IAM_SERVICE_FIREBASE_API_KEY` | unset | A Firebase API key the server may use, only for revoking Sign in with Apple when an account is deleted. |

`LOG_LEVEL` and `NODE_ENV` are shared logging/runtime configuration. An unset `NODE_ENV` counts as `production`.

## Tests

Tests run against an in-memory MongoDB.

## Migrations

Changes to stored records are in `domains/workspace-domain/src/workspace.migrations.ts`. `src/migrate.ts` runs them as a deploy step
of its own, before a version that needs them takes traffic; the service never does. It needs only `MONGO_URI` and, when set,
`MONGO_DB_NAME`.

- Run `pnpm nx run iam-service:migrate`, first with `--dry-run`, which only lists what would run. `pnpm nx migrate` is Nx's own command.
- In the image, start Node with `migrate.js` instead of `main.js`.

## Commands

```bash
pnpm nx run iam-service:typecheck          # type-check the service and its dependencies
pnpm nx run iam-service:test               # run the service tests
pnpm nx run iam-service:serve              # run locally
pnpm nx run iam-service:build              # create the deployable bundle
pnpm nx run iam-service:prune              # create the deployment manifest and workspace modules
pnpm nx run iam-service:sync-deploy-deps   # check the bundle dependencies against the deploy manifest
pnpm nx run iam-service:migrate            # change stored records before a deploy (--dry-run: only list)
pnpm nx run iam-service:purge-accounts     # count the deleted accounts that are due (--apply: erase them)
pnpm nx run iam-service:docker:build       # build the container image
pnpm nx run iam-service:docker:run         # run the container image
```
