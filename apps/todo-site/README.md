# @gentlemans-stack/todo-site

The public website of the example app: a landing page, privacy policy, terms of use, and pages to delete and restore an account.
It builds to static files in `dist/client`, in English (`/`) and German (`/de`), with a 404 page in each. It has no dashboard
and no analytics.

**The privacy policy and terms (`src/features/legal/`) are starting texts, not legal advice.** Fill in every `[…]` gap and have
them checked by someone qualified before you publish them.

## Settings

Copy `.env.example` to `.env`, which git ignores, and fill it in. The values are built into the pages, so build again after a
change. A Firebase web API key is public by design; it stays out of this repository so a copy of the project never talks to your
Firebase project.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_APP_STORE_URL`, `VITE_PLAY_STORE_URL` | unset | Store links. Unset shows that the app is not there yet. |
| `VITE_SUPPORT_EMAIL` | unset | Contact address in the footer and on the account pages. |
| `VITE_SITE_URL` | unset | This site's public address, for the picture in shared links. |
| `VITE_IAM_URL` | `http://localhost:33001` | Your `iam-service`. |
| `VITE_FIREBASE_API_KEY` | unset | Your Firebase web API key. Unset turns the account pages off. |
| `VITE_FIREBASE_AUTH_DOMAIN` | unset | Your project's `authDomain`. Unset leaves out Google and Apple sign-in. |
| `VITE_FIREBASE_AUTH_EMULATOR_URL` | unset | Local development only, for example `http://127.0.0.1:9099`. |

`.env` stays on your computer. A teammate makes their own from the values above, which the Firebase console shows. CI has no
`.env`: a job that builds or deploys the site takes the same names as environment variables. Keep them as repository variables
and add each one under `env` in that job; `.github/workflows/deploy-cloud-run.yml` does not pass them yet.

## Pictures and icons

The store pictures, the share card and the favicons in `public/` are generated and committed. Never edit them.

```bash
pnpm nx run todo-mobile:capture        # screenshots on made-up data; needs one booted iOS simulator
pnpm nx run todo-mobile:store-assets   # store listing pictures in dist/todo-mobile/store
pnpm nx run brand-assets:website -- --app=todo-mobile   # public/shots, og-default.png, favicons
pnpm brand                             # favicons, from docs/brand
```

Capture runs on simulators only, not on a phone. Use a simulator that is not signed in to an Apple Account: a sign-in dialog
covers the app and the checks reject the run. Which screens the site shows is set in
`apps/todo-mobile/brand-assets.config.json` (`website`) and `src/features/landing/pictures.ts`.

## Account pages

`/account/delete` is the web link Google Play asks for to delete an account; `/account/restore` restores one within the restore
period. They need `iam-service` with Firebase sign-in, and its `IAM_SERVICE_TRUSTED_ORIGINS` must list this site's origin.

- **Sign-in:** email and password, and Google and Apple in a popup. A Google or Apple sign-in that has no account is refused, and
  the Firebase user it made is deleted again.
- **Apple:** deleting an account that has Sign in with Apple asks for Apple once more, to revoke its access. If that stays
  pending, the page offers to try again while the account can still be restored. Revoking needs `IAM_SERVICE_FIREBASE_API_KEY`
  ([iam-service](../../services/iam-service/README.md#deleting-a-person)).
- A person who is the only owner of a workspace with other members hands it over in the app first.

For Google and Apple, in the Firebase console: turn both providers on under Authentication, Sign-in method, and add this
site's domain under Settings, Authorized domains. Apple also needs a Services ID whose return URL is
`https://<authDomain>/__/auth/handler`. The security policy and `Cross-Origin-Opener-Policy: same-origin-allow-popups` that the
popups need come from `scripts/web/prepare-static-deploy.mjs`; send both if you host the files another way. The Firebase SDK
is loaded by the two account pages only.

## Commands

```bash
pnpm nx run todo-site:test        # unit and component tests
pnpm nx run todo-site:typecheck
pnpm nx run todo-site:build       # static pages in dist/client
pnpm nx run todo-site:e2e         # axe and the security policy on the built pages, both languages and themes
pnpm nx build todo-site && node scripts/checks/check-bundle-size.mjs todo-site   # budget.json
```

`pnpm nx run todo-site:dev` runs it on port 4300. Add `http://localhost:4300` to `IAM_SERVICE_TRUSTED_ORIGINS` to use the
account pages locally. Install the test browser once with `pnpm exec playwright install chromium`.

CI (`site` in `.github/workflows/ci.yml`) checks the sizes, Lighthouse (`lighthouserc.json`) and `e2e`.

## Deploy

The site is static files behind an unprivileged nginx, so any Docker host works.

```bash
pnpm nx run todo-site:docker:build   # builds the pages, writes build/deploy/nginx.conf and the image
pnpm nx run todo-site:docker:run
```

`scripts/web/prepare-static-deploy.mjs` writes the security policy from the built pages and the same `VITE_` settings, so build
again after a change. Without a build of the image, serve `dist/client` from any static host and copy the headers from
`build/deploy/nginx.conf`.

Cloud Run is optional (`cloud-run.config.sh`). See what a deploy would do, without doing it:

```bash
VITE_IAM_URL=https://auth.example.com bash platforms/gcp/cloud-run/deploy-cloud-run.sh todo-site --dry-run --skip-secret-sync
```
