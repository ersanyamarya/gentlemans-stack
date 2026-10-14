# syntax=docker/dockerfile:1

FROM docker.io/node:lts-alpine AS dependencies

RUN corepack enable

WORKDIR /app

COPY dist .

# The pruned lockfile still lists devDependencies, so package.json must keep them too for --frozen-lockfile to match;
# --prod then skips installing them.
RUN CI=true pnpm install --frozen-lockfile --prod

FROM docker.io/node:lts-alpine AS runner

WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/main.js ./main.js
COPY --from=dependencies --chown=node:node /app/package.json ./package.json

USER node

CMD [ "node", "main.js" ]
