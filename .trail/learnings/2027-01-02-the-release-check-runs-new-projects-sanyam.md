---
title: "The release check runs new projects' own CI locally, but some steps cannot run in act"
author: Sanyam
date: 2027-01-02
branch: feat/starter
cost: { minutes: 1, tokens: 3852 }
id: l-34dacdd5
scope: repo
status: active
src: agent
touches:
  - scripts/release/release-plan.mjs
  - ".github/workflows/_budgets.yml"
---

## Decided
Before a release tag, a local check makes every product variant from the committed files, runs the tests as a new user would (no env file, no emulator), and runs a new web and app project's own CI with act. 2.0.0 shipped because only the stack itself was tested. The tag check compares file trees, not commits, because the tag sits on the merge commit.
In the code: `pnpm release:check`, `scripts/release/release-check.mjs`, `scripts/release/release-plan.mjs`, `.github/workflows/_budgets.yml`.

## Tried and ruled out
Uploading artifacts and Lighthouse inside act: act's artifact server rejects `upload-artifact@v7`, and the Lighthouse action fails to load its own `ws` module. Those steps are removed from the copy act runs. Flutter jobs: no Flutter SDK for Linux arm64.

## Watch out
A script that starts the local package registry must call process.exit, or the registry child keeps it alive. Starting iam-service and todo-service with `nx serve` at the same moment makes their builds of the shared libraries fail; start one after the other.
