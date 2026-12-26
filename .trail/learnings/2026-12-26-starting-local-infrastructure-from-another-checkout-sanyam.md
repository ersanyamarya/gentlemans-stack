---
title: Starting local infrastructure from another checkout swaps the database under the first one
author: Sanyam
date: 2026-12-26
branch: docs/firebase-real-device
cost: { minutes: 106, tokens: 409201 }
id: l-09cbc067
scope: repo
status: active
src: agent
touches:
  - LOCAL_INFRA/docker-compose.yml
---

## Decided
- Run `pnpm infra:up` only from the main checkout, also when services run from a git worktree. The containers are already reachable from there.
- Why: the compose project name is fixed and the database files are bind mounts relative to the compose file, so a second checkout re-creates the containers on its own empty data folder.

## Watch out
- Nothing fails at first: services connect to an empty database and sign-ins create fresh users. Removing that checkout then leaves mongodb exited, pointing at a folder that is gone.
- The real data is untouched. Running `pnpm infra:up` in the main checkout brings it back.

In the code:
- LOCAL_INFRA/docker-compose.yml (name: gentlemans-stack, ./mongo-data, ./redis-data)
