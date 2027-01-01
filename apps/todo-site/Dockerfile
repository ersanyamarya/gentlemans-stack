# syntax=docker/dockerfile:1

# Serves the prerendered pages. Build on the host first (the `docker:build` target does both), which also writes the headers
# to build/deploy/nginx.conf.
FROM docker.io/nginxinc/nginx-unprivileged:stable-alpine

COPY build/deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/client /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
