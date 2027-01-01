---
title: "A new app project keeps Firebase values out of git and gets none of the stack's own notes"
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 22, tokens: 211537 }
id: l-7bf64483
scope: repo
status: active
src: agent
touches:
  - scripts/project/lib/docs.mjs
---

## Decided
The user chose that a project made with Firebase sign-in ignores its real Firebase files by default, like the example app, and that new projects do not receive the stack's changelog, product and design notes or plans.
In the code: the ignore lines are in apps/todo-mobile/.gitignore and only the Better Auth removal list strips them. The app product's removals are appDocsPlan in scripts/project/lib/docs.mjs; the web product's are docsPlan.

## Tried and ruled out
Deleting the starter plan alone: the sync engine's code cites numbered rules that only lived there, so they moved to docs/sync-engine-rules.md.

## Watch out
A fresh clone has no local Firebase files, so a release build uses the demo project. Teammates run firebase-setup again; CI needs the files from secrets.
In the code: check_build_config.dart does not refuse the demo options.
