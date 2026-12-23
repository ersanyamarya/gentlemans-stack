# Email delivery plan

Password reset and email verification mails get sent for real: iam-service calls `libs/email` with the SMTP connector
directly, with no queue. `todo-ui` gets the forgot-password, reset-password and verify-email pages, and local development
gets a mail catcher (Mailpit). When every phase is done, a developer can run the stack, ask for a reset, open the mail at
`http://localhost:8025` and set a new password. Verifying an address stays optional for sign-in.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` to `[x]`) when its check passes. Never commit, push
  or open a pull request unless the user asks for it in that session; leave the changes uncommitted and ask "commit?".
- Branching: one branch for the whole plan, `feat/email-delivery`, and one pull request into `main`. `main` is protected:
  the pull request needs its required checks and is rebase-merged. Ask the user before creating the branch.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - 1.5, the mailer: an error that escapes tells an attacker which accounts exist, and an address or token that leaks into a
    log is hard to spot in review.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Its rows run inline.
- **`claude-agent/haiku` and `claude-agent/opus` rows run as subagents**: pass the string as the `model` parameter of the
  OpenCode `subagent` tool. The brief must stand alone: task row, files, ground rules, "Done when" check and, for
  `claude-agent/opus`, its reason. The coordinator reviews the diff, runs `pnpm nx test <project>`, then ticks the box.
- **Batch:** consecutive `claude-agent/haiku` rows on nearby files go to one subagent; a lone one-file row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session only if the user wants to steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- Read [AGENTS.md](../AGENTS.md) first: factory functions, sorted keys, `type` over `interface`, `evlog` only, tests that fail when
  the code breaks. Run tasks through `pnpm nx`.
- **Where code goes.** The mail table and the mailer live in `services/iam-service/src/lib/email/`. Templates are in
  `apps/email-templates`, rendering stays in `libs/email`, and SMTP stays in `connectors/smtp-email-connector`.
- **No new external dependency** is needed. After adding a runtime import to iam-service, run `pnpm sync:deploy-deps iam-service`.
- **Never log or trace** an email address, a name, a token or a link. SMTP errors often quote the recipient, so log only the
  error code and the SMTP response code, never the message.
- **Same answer for everyone.** `/request-password-reset` and `/send-verification-email` must respond the same whether or not
  the account exists. A failed send never changes a response.
- Observability stays a no-op with `OTEL_SDK_DISABLED=true`, which tests set.
- Unit tests mock the vendor SDK, as `smtp-email-connector.spec.ts` does. The e2e run covers real SMTP. Only one worktree at a
  time runs the app or the e2e tests.
- **Facts checked on 2026-12-23** (recheck with Context7 or the installed source if a version moves):
  - Better Auth 1.7 passes `{ user, url, token }` to both mail callbacks. Opening `GET /verify-email` verifies the address
    at once, so a mail scanner would do it. The GET reset link only redirects.
  - Verification mail on sign-up needs `sendOnSignUp: true`. A reset keeps old sessions unless
    `revokeSessionsOnPasswordReset` is true.
  - Better Auth's own limits already cover both request endpoints: 3 per minute per IP.

### Sending without waiting

The mail callbacks start the send and return at once. The mailer keeps each running send in a set, catches and logs every
failure, and lets shutdown wait for the set to empty.

- **Why.** Better Auth's docs say to avoid awaiting the send, because the extra time shows that an account exists. Better Auth
  does the same lookup work for an unknown address, but it waits for the callback unless told otherwise.
- **Why not `advanced.backgroundTasks.handler`.** It covers reset and sign-up mails, but not `/send-verification-email`, which awaits
  the callback directly. That endpoint pads its answer to 500 ms, and a slow SMTP server would exceed it. Not waiting inside
  the callback covers every path with one rule.
- **Trade-off: lost mails.** There is no retry. If the mail server is down or the process crashes mid-send, the mail is gone, the
  log has one error line, and the user asks again. Retries are what the planned BullMQ work adds.
- **Trade-off: Cloud Run.** With request-based billing the CPU is throttled once the response is sent, so a send can stall or time
  out. Running iam-service there needs instance-based billing (`--no-cpu-throttling`). No iam-service Cloud Run config exists and
  none is planned, so this plan only documents the requirement.

## Phase 0: Reliable foundations and a local mail catcher

**Value:** A deploy no longer cuts off work in progress, one failed SMTP check no longer blocks later mails, and developers have an inbox to look at.
**Done when:** `pnpm nx test server-setup` and `pnpm nx test smtp-email-connector` pass with the new cases; after `pnpm infra:up`,
`http://localhost:8025` shows Mailpit's inbox; `node scripts/checks/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [x] | 0.1 In `libs/server-setup/src/lib/graceful-shutdown/index.ts`, await `onShutdown` on both SIGINT and SIGTERM before `process.exit` (today it is called and not awaited, so a running send would be cut off). Cap the wait at 8 seconds, exit 1 when cleanup throws or times out, and ignore a second signal. Add `graceful-shutdown.spec.ts` for each case. todo-service gains this too. | claude-agent/sonnet |
| [x] | 0.2 In `connectors/smtp-email-connector/src/smtp-email-connector.ts`, let `send` and `getConnection` depend only on the transporter existing, never on the last health check. Make `connect` log a failed `verify()` as a warning and return, so a mail outage cannot stop a service from starting. `healthCheck` keeps reporting the real state. Update the spec: a send works after a failed check, and still throws before `connect` and after `disconnect`. Update the package README. | claude-agent/sonnet |
| [x] | 0.3 Add a `mailpit` service to `LOCAL_INFRA/docker-compose.yml`: image `axllent/mailpit:v1.35.1`, ports bound to `127.0.0.1` with `MAILPIT_SMTP_PORT` (1025) and `MAILPIT_UI_PORT` (8025), and a healthcheck so `docker compose up --wait` works (confirm the command in Mailpit's docs). No volume: mails may vanish on restart. Add both ports to `LOCAL_INFRA/.env.example` and a line to `LOCAL_INFRA/README.md`. | claude-agent/haiku |

## Phase 1: Reset and verification mails are sent

**Value:** Signing up or asking for a password reset puts a real, branded mail in the inbox.
**Done when:** `pnpm nx test iam-service` passes; a sign-up and a reset request each put one mail in Mailpit; with Mailpit
stopped, iam-service still starts and known and unknown addresses get the same response; a search of the service logs and the
trace finds no address or token.

| Done | Task | Model |
|---|---|---|
| [ ] | 1.1 With the `email-templates` skill, add `reset-password.tsx` and `verify-email.tsx` under `apps/email-templates/src/emails/`. Props: `actionUrl`, `expiresInMinutes`, `name`, and the brand props `welcome.tsx` has. Copy says what to do if the reader did not ask for it. Export both from `src/index.ts` and check them in `email:dev`, light and dark. | claude-agent/sonnet |
| [ ] | 1.2 Extend `services/iam-service/src/lib/config/index.ts`: `webAppUrl` (`IAM_SERVICE_WEB_APP_URL`, default `http://localhost:4200`, https required in production) and SMTP host, port, user, password and from address (`IAM_SERVICE_SMTP_*`, `IAM_SERVICE_EMAIL_FROM`). User and password must be set together, and `secure` is true for port 465. Test each rule. | claude-agent/sonnet |
| [ ] | 1.3 Add the 1.2 variables to `.env.example`, pointing at Mailpit (`localhost`, 1025, no login), and to the configuration table in `services/iam-service/README.md`. | claude-agent/haiku |
| [ ] | 1.4 In `services/iam-service/src/lib/email/`, write the mail table: an input union on `kind` (`resetPassword`, `verifyEmail`) with `name`, `to` and `token`, and one entry per kind (template, subject, props), typed so that a missing kind fails to compile. Links are `<webAppUrl>/reset-password#token=...` and `<webAppUrl>/verify-email#token=...`: a fragment never reaches a server log. Test the subject and link of each kind. | claude-agent/sonnet |
| [ ] | 1.5 In the same folder, write `createAuthMailer({ emailSender, logger, rateLimiter, webAppUrl })` with `send(input)` and `drain()`. `send` returns nothing, never throws, and follows "Sending without waiting". It logs success and failure with kind and user id, plus only the error code and SMTP response code on failure. Before sending, check the existing `rateLimiter` with a SHA-256 of kind and address as the key, 3 per 15 minutes; over the limit, skip and log. `drain` waits for running sends. Test: a rejected or synchronous error never escapes, `send` returns before SMTP answers, and no logged value contains the address, name, token or link. | claude-agent/opus |
| [ ] | 1.6 In `services/iam-service/src/lib/auth.ts`, take the mailer and call it from `sendResetPassword` and `sendVerificationEmail`. Set `sendOnSignUp: true` and `revokeSessionsOnPasswordReset: true`; leave `requireEmailVerification` off. Test: identical responses for known and unknown addresses, also when sending fails or hangs; sign-in works unverified; old sessions end after a reset; an email change sends a mail to the new address. | claude-agent/sonnet |
| [ ] | 1.7 Wire `services/iam-service/src/main.ts`: connect the SMTP connector with explicit connection, greeting and socket timeouts of 5 seconds, add it to `getHealthData`, and on shutdown drain the mailer, then disconnect SMTP, then MongoDB. Add the new packages to `package.json` and the `tsconfig.app.json` references, then run `pnpm sync:deploy-deps iam-service`. Build the Docker image and log its size before and after, because `react-email` may pull in its dev tooling. | claude-agent/sonnet |
| [ ] | 1.8 Keep the verification token out of telemetry: it is in the query string of `GET /api/auth/verify-email`. Add that path to `logExclude` in `create-app.ts`, and check the server span's URL attributes in `libs/observability/src/lib/create-sdk.ts`; strip the query string there if it is recorded. Test both. | claude-agent/sonnet |
| [ ] | 1.9 Update `services/iam-service/README.md` (mails are sent, no retry, the Cloud Run requirement from "Sending without waiting"), `docs/identity.md` and the email entry in `docs/stack-frontend.md`. | claude-agent/haiku |

## Phase 2: Account recovery pages in todo-ui

**Value:** Someone who forgot their password can get back in without help, and can confirm their address from the mail.
**Done when:** `pnpm nx test todo-ui` passes, and `pnpm nx e2e todo-ui` passes the new recovery and verification specs, locally and in CI.

| Done | Task | Model |
|---|---|---|
| [ ] | 2.1 Add `apps/todo-ui/src/routes/forgot-password.tsx` in the layout of `login.tsx`, and a "Forgot password?" link on the sign-in form. One email field on `useState` (the repo rule for single-field forms), calling `authClient.requestPasswordReset`. After submitting, always show the same message: if the account exists, a mail is on its way, and if none arrives in a few minutes, try again. Only a rate limit or a network failure shows an error. Messages in `messages/en.json` and `messages/de.json`. | claude-agent/sonnet |
| [ ] | 2.2 Add a small helper in `apps/todo-ui/src/lib/` that reads `#token=` in the browser and then removes it from the address bar with `history.replaceState`. It must work with server rendering, where no fragment exists. Unit test it. | claude-agent/sonnet |
| [ ] | 2.3 Add `reset-password.tsx`: with the `form-builder` skill, a form that reuses `NewPasswordFields` and the shared `password` rule, and calls `authClient.resetPassword`. On success go to `/login` with a confirmation. A missing, used or expired token shows one message and a link to `/forgot-password`. | claude-agent/sonnet |
| [ ] | 2.4 Add `verify-email.tsx`: a "Confirm my email" button calls `authClient.verifyEmail`; opening the page does nothing by itself. Show the result. On an expired link, a signed-in user gets a resend button (`authClient.sendVerificationEmail`) and a signed-out one a link to sign in. Refresh the session afterwards so the account page shows the new state. Test every state. | claude-agent/sonnet |
| [ ] | 2.5 Add `apps/todo-ui/e2e/recovery.spec.ts` with a helper that finds a mail by recipient through Mailpit's HTTP API (check the endpoint in Mailpit's docs) and polls, because sending happens after the response. Cover: reset a password and sign in with it, the used link being refused, and verification happening on the button and not on page load. Use a fresh user from `signUp`, and stay within the limits of 3 reset requests and 5 sign-ins per minute per IP. Never print a token. Add the three pages to `accessibility.spec.ts`. | claude-agent/sonnet |
| [ ] | 2.6 In `.github/workflows/_verify.yml`, start Mailpit with MongoDB and Redis for the e2e job. Make the service list a workflow input that defaults to `mongodb redis mailpit`, so a downstream project without Mailpit can override it. Run `actionlint`. Update the e2e row in `docs/ci-cd.md`, the header comment in `playwright.config.ts` and `apps/todo-ui/README.md`. | claude-agent/haiku |

## Phase 3: Close out

**Value:** The docs match what ships, and the next person can see what is left.
**Done when:** `pnpm verify`, `pnpm test:scripts`, `pnpm check:mutations` and `node scripts/checks/docs-lint.mjs` pass, and this file is gone.

| Done | Task | Model |
|---|---|---|
| [ ] | 3.1 Run `pnpm check:mutations` and add tests for the breaks nothing notices. Never lower a limit. | claude-agent/sonnet |
| [ ] | 3.2 Update `docs/backlog.md`. Under Built, add "Email delivery", one line and a link, and delete the "Email delivery" bullet. Keep "Background jobs with BullMQ on Redis" as planned, and add that moving the auth mails onto it would give them retries. Keep the entries for verified email on invite accept and for mobile recovery, reworded because email now exists, and add real workspace invite mails. Check `docs/overview.md` and the root `README.md`. | claude-agent/haiku |
| [ ] | 3.3 Record what is not obvious in `docs/learnings.md`, newest first and short: `/verify-email` acting on GET, `/send-verification-email` bypassing the background handler, SMTP errors that quote the recipient. Save the choice of direct sending over a queue with `trail note`, then run `trail check`. | claude-agent/sonnet |
| [ ] | 3.4 Delete `docs/email-delivery-plan.md` (finished plans are not kept) and any link to it. Prepare the pull request text from `.github/pull_request_template.md` with the output of `pnpm review:focus`, and show it to the user. | claude-agent/haiku |

## Out of scope

Later work, recorded in the backlog by 3.2:

- Background jobs with BullMQ on Redis, and with them automatic retries of failed mails.
- Real workspace invite mails, and requiring a verified email to accept an invite.
- Password reset and email verification screens in `todo-mobile`.

Not planned here:

- Requiring a verified email to sign in, and a "not verified" banner in the dashboard.
- A Cloud Run config for iam-service.
- Translated mails, bounce handling, and a welcome mail.
- Auditing password resets.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-23 | User: send reset and verification mails, add the web pages and Mailpit. Verification is not required to sign in. Invite mails, verified email on invite accept and mobile screens come later. |
| 2026-12-23 | User: send mails with a direct call and skip BullMQ for now. This replaces the earlier choice of BullMQ first. BullMQ stays in the backlog as planned work. |
| 2026-12-23 | User: one branch and one pull request. Models are `claude-agent/haiku`, `claude-agent/sonnet` and `claude-agent/opus`. |
| 2026-12-23 | Planner: the callbacks do not wait for SMTP, as Better Auth's docs recommend. The costs are in "Sending without waiting". |
| 2026-12-23 | Planner, to confirm: a password reset signs the user out everywhere, because a reset often follows a stolen password. |
| 2026-12-23 | Planner, to confirm: at most 3 mails of one kind to one address per 15 minutes, dropped silently above that. Better Auth limits only by IP, so many IPs could flood one inbox. It reuses the existing MongoDB rate limiter. |
| 2026-12-23 | Planner: links open todo-ui with the token in the fragment and a button does the work, because Better Auth's own verify link acts on GET. |
