---
title: Overview
description: What Gentleman's Stack gives you, how its apps, services and infrastructure connect, and the todo example that shows every layer.
---

# Overview

Gentleman's Stack is a production-grade SaaS foundation in one Nx monorepo: a web app, a mobile app, APIs, sign-in, an
admin portal and workspaces, with written rules that AI assistants follow. Setup and commands are in the
[README](../README.md).

## What you get

![todo-ui and todo-mobile call todo-service and iam-service, which store in MongoDB and Redis; telemetry goes to the Collector and Grafana](diagrams/system-map.svg)

- Two services. `services/iam-service` signs people in and owns workspaces, members, invitations and the audit feed. `services/todo-service` is the worked example of a product API. Each one serves typed RPC under `/rpc`,
  plain HTTP under `/api`, an OpenAPI document and a Scalar reference at `/docs`.
- `apps/todo-site` is the static website of the app product: landing page, privacy and terms drafts, and account deletion
  and restore ([README](../apps/todo-site/README.md)).
- Two apps. `apps/todo-ui` is the TanStack Start web app. `apps/todo-mobile` is a Flutter app themed from the same
  tokens; it signs in against iam-service, manages workspaces and todos, and keeps working offline, syncing changes when it reconnects.
- Sign-in. A new web product uses Better Auth. The stack also has Firebase sign-in, for the app product that is coming.
  [Identity](identity.md) compares them.
- Error reporting. Web app and service errors go through the OpenTelemetry Collector to one Grafana dashboard with
  alerts, with no vendor SDK. See [errors](observability.md#errors).
- Local infrastructure. `LOCAL_INFRA` starts MongoDB (a single-node replica set), Redis, Mailpit (a local mail
  server), the OpenTelemetry Collector and Grafana, with this repository's dashboards, in Docker.
- CI and CD. GitHub Actions runs the checks on every pull request with cached installs and builds, scans for secrets and
  vulnerable dependencies, publishes the docs site, and deploys a service to Cloud Run on request. See [CI and CD](ci-cd.md).
- Generators. `tools/nx-plugin` creates every new model, contract, domain, service and app, so new code starts in the
  same shape as the example. See [generators](generators.md).

## What is missing

- Billing, notifications and file upload.
- The app product (a Flutter app and a marketing website), which is coming. It will have no admin screens. See
  [choosing a product](choosing-a-product.md).
- A checked cloud deploy. The Cloud Run deploy was checked by dry run only, never on a real project. Cloud Run is optional: the
  services and the web app ship as Dockerfiles, and another host needs its own deploy settings.
- Safeguards for health data and other sensitive personal data. **The starter is not ready for real health data.** Missing are:
  a record of consent, a full export and purge of a person's data, a log of who read a record, encryption of chosen fields,
  retention periods, required two-factor sign-in for admins, and a backup that was restored once as a test. You also need
  contracts with your providers and legal advice, which no code replaces. See the
  [backlog](backlog.md#personal-and-health-data-not-started).
- A privacy policy. The web app has a page at `/privacy`, linked from sign-in and sign-up, that says on top that it is a
  template. Its texts are the `privacy_*` messages in `apps/todo-ui/messages`; fill in every text in brackets before launch.

## The worked example

`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`, `services/todo-service` and `apps/todo-ui` are one
feature carried through every layer. Read them in that order to see how a feature is built, point a generator at them, and
diff your code against them. They exist to be copied in shape, not deleted on day one.

## Where to read next

| You want to | Read |
| --- | --- |
| See how the code is split and why | [Architecture](architecture.md) |
| Start a project of your own | [Choosing a product](choosing-a-product.md), [Using the packages](using-the-packages.md) |
| Add an endpoint or an app | [Adding an endpoint](adding-an-endpoint.md), [Adding a mobile app](adding-a-mobile-app.md) |
| Know why a library was picked | [Stack](stack.md) |
| Know the rules a reviewer checks | [Principles](principles.md) |
| Use one package | Its README, under Reference |
