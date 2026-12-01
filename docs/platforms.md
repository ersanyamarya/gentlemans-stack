---
title: Platforms
description: Where code for one cloud lives, who may import it, and how the core stays free of any cloud provider.
---

# Platforms

## What it does

`platforms/<cloud>/<pkg>` holds code that only makes sense on one cloud. The rest of the repo, the core, names no cloud,
so a project can run anywhere Docker runs and add a cloud by adding a package.

## How it works

Today there are two packages, both for Google Cloud.

- `platforms/gcp/auth-firebase` holds two Firebase `AuthProvider`s built on `libs/auth`, each behind its own subpath
  export: `./admin` and `./jwks`.
- `platforms/gcp/cloud-run` holds the Cloud Run deploy and cleanup scripts. They are bash, not an Nx project, and build
  on the core `docker:build` target.

A platform package may import `libs/`, `connectors/` and `models/`. Only `services/` and `apps/` import a platform, and the
core never does.

## Why it's this way

- A core that names no cloud can move between clouds without edits. Docker is the packaging format everywhere.
- A subpath export per vendor SDK means a service that does not use Firebase never loads it.
- The vendor-neutral option stays in the core: `createJwtAuthProvider` in `libs/auth` verifies any standard JWT.
- The reasoning in full is on [the stack page](stack-operations.md#no-cloud-provider-in-the-core).

## In the code

- The `platforms` zone in `.fallowrc.json` sets what a platform may import, and no core zone may import it.
  `fallow architecture --boundaries` fails on a breach.
- `deployable-service --platform=gcp --deploy=cloud-run` wires a service to both packages (see [generators](generators.md)).
- The [Cloud Run README](../platforms/gcp/cloud-run/README.md) covers deploying.

## Rules

- Never name GCP, Firebase, AWS or another cloud in `models/`, `libs/`, `connectors/`, `contracts/` or `domains/`.
- For a new cloud feature, define the port in the core and write the adapter under `platforms/<cloud>/`.
- Keep each vendor SDK behind its own subpath export.
