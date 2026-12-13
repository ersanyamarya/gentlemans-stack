---
title: Deploy to Fly.io (example)
description: An example, not a supported target. Run the same Docker image of todo-service on Fly.io, to show how a stack service deploys outside Google Cloud.
status: draft
---

# Deploy to Fly.io (example)

## What it does

This page is an example. The stack does not deploy to Fly.io, ships no Fly configuration and tests none of this; Cloud Run is the
deploy path the stack supports. Read it as a pattern for taking the service image to another host, and adapt it to yours.

Every stack service builds to one Docker image with the core `docker:build` target. Cloud Run is one place to run it
(see [platforms](platforms.md)). This guide runs the same image of `todo-service` on Fly.io, to show that nothing in the
core ties a service to a cloud. It is a guide only: the commands were checked against Fly's documentation, not run
against a live account, so the page is marked draft.

## How it works

Fly runs a Docker image as a Machine behind its proxy. The image is the one the Dockerfile in `services/todo-service`
builds; Fly needs only the port it listens on and its environment.

1. Install `flyctl` and sign in: `fly auth login`.
2. Create the app without deploying it, from the service folder, and answer no to a database:

   ```bash
   cd services/todo-service
   fly launch --no-deploy --name <your-app> --region <region>
   ```

3. Edit the generated `fly.toml` so the service listens where the image does:

   ```toml
   [http_service]
     internal_port = 33002
     force_https = true

     [[http_service.checks]]
       grace_period = "10s"
       interval = "15s"
       method = "GET"
       path = "/"
       timeout = "3s"
   ```

   The service answers its health document at `/` (the `healthRoute` default in `libs/server-setup`).

4. Set the configuration. Plain values and secrets use the same names the service reads (see its README):

   ```bash
   fly secrets set MONGO_URI=<uri> TODO_SERVICE_REDIS_URI=<uri> --app <your-app>
   fly secrets set TODO_SERVICE_API_ADDRESS=https://<your-app>.fly.dev TODO_SERVICE_IAM_URL=<iam-url> \
     TODO_SERVICE_TRUSTED_ORIGINS=<todo-ui-origin> NODE_ENV=production --app <your-app>
   ```

5. Build the image, push it to Fly's registry and deploy that image:

   ```bash
   pnpm nx docker:build todo-service
   fly auth docker
   docker tag todo-service:latest registry.fly.io/<your-app>:<tag>
   docker push registry.fly.io/<your-app>:<tag>
   fly deploy --app <your-app> --image registry.fly.io/<your-app>:<tag>
   ```

## What to know

- MongoDB and Redis are not part of Fly's app platform here. Point `MONGO_URI` and `TODO_SERVICE_REDIS_URI` at hosted
  instances that accept connections from Fly.
- The service must reach IAM at `TODO_SERVICE_IAM_URL`, so deploy `iam-service` too, or point at one that is running.
- The Cloud Run workflow (`.github/workflows/deploy-cloud-run.yml`) does not deploy to Fly. A workflow for Fly would run
  step 5 with a Fly deploy token kept as a repository secret.

## Rules

- Keep Fly-specific files (`fly.toml`) out of the core folders that the layers forbid from naming a cloud. A project that
  deploys to Fly keeps the file next to the service and documents it here.
