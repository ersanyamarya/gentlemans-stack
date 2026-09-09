# syntax=docker/dockerfile:1

FROM docker.io/node:lts-alpine AS dependencies

RUN corepack enable

WORKDIR /app

COPY dist .

# Nx preserves devDependencies in package.json while pruning them from the deployment lockfile.
RUN node -e 'const fs = require("node:fs"); const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8")); delete packageJson.devDependencies; fs.writeFileSync("package.json", JSON.stringify(packageJson, null, 2) + "\n");'

RUN CI=true pnpm install --frozen-lockfile --prod

FROM docker.io/node:lts-alpine AS runner

WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=dependencies --chown=node:node /app/main.js ./main.js
COPY --from=dependencies --chown=node:node /app/package.json ./package.json

USER node

CMD [ "node", "main.js" ]
