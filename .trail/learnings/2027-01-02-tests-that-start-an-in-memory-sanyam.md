---
title: "Tests that start an in-memory database at the same time can collide, so a start is retried"
author: Sanyam
date: 2027-01-02
branch: feat/starter
cost: { minutes: 1, tokens: 0 }
id: l-95d4c6d8
scope: repo
status: active
src: agent
---

## Decided
Service tests start their in-memory replica set through `startReplSet` in `services/iam-service/__tests__/support/start-replset.ts`, which tries again. Test files run in parallel, and two can pick the same free port before either listens on it.

## Tried and ruled out
Running the test files one at a time: it would slow every run to avoid a rare collision.

## Watch out
The log shows follow-on errors first (refused connection, shutdown in progress, cannot close undefined). Search it for "already in use". Domain package tests start their own sets and have not shown this.
