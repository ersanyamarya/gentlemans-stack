# syntax=docker/dockerfile:1

FROM docker.io/node:26-alpine AS dependencies

# Node 26 no longer ships corepack, so pnpm comes from npm; keep the version in line with the repo's pnpm.
# Keep this equal to pnpm-version in .github/actions/setup/action.yml.
ARG PNPM_VERSION=12.30.1
RUN npm install --global pnpm@$PNPM_VERSION

WORKDIR /app

COPY dist .

# The pruned lockfile still lists devDependencies, so package.json must keep them too for --frozen-lockfile to match;
# --prod then skips installing them.
# evlog and better-auth list web frameworks as peer dependencies, so the lockfile pulls them in; no service imports them.
RUN CI=true pnpm install --frozen-lockfile --prod \
  && rm -rf node_modules/.pnpm/next@* node_modules/.pnpm/@next+* node_modules/.pnpm/nitro@* node_modules/.pnpm/playwright*

FROM docker.io/node:26-alpine AS runner

WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/main.js ./main.js
COPY --from=dependencies --chown=node:node /app/instrument.js ./instrument.js
COPY --from=dependencies --chown=node:node /app/migrate.js ./migrate.js
COPY --from=dependencies --chown=node:node /app/purge-accounts.js ./purge-accounts.js
COPY --from=dependencies --chown=node:node /app/package.json ./package.json

USER node

CMD [ "node", "--require", "./instrument.js", "main.js" ]
