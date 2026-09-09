# syntax=docker/dockerfile:1

FROM docker.io/node:lts-alpine AS runner

WORKDIR /app

COPY --chown=node:node .output .

USER node

ENV NODE_ENV=production

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/ || exit 1

CMD [ "node", "server/index.mjs" ]
