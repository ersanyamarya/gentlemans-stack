---
title: "The phone app's demo mode is the screenshot test run, never code inside the app"
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 13, tokens: 141892 }
id: l-d3e827f8
scope: repo
status: active
src: agent
---

## Decided
Made-up data for screenshots lives beside the capture test, so no define given to a release build can switch it on. Onboarding only stands in front of a plain start (home or login); a start from a link is never interrupted.

In the code: apps/todo-mobile/integration_test/demo_data.dart, test/demo_mode_test.dart, authRedirect in lib/core/router/app_router.dart.

## Tried and ruled out
A demo switch inside lib/ guarded by release mode: it would ship the code and depend on the guard being right.

## Watch out
In a widget test, awaiting a language change inside runAsync never completes and the test hangs until its timeout. Start the change without awaiting it, then settle the frames.
