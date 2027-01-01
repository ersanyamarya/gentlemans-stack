---
title: A copied-file upgrade is only whole when the sign-in service comes with the contract changes
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 17, tokens: 174349 }
id: l-4c1f63f6
scope: repo
status: active
src: agent
touches:
  - scripts/project/sync-skills.mjs
  - scripts/project/lib/update.mjs
  - scripts/lib/local-packages.mjs
  - docs/upgrading.md
---

## Decided
The upgrade page tells people to take the sign-in service at their own terminal when a release changes the contracts, and the update command warns about it. The skills copy applies the same renames as project creation before comparing, because otherwise renamed files look edited by the user.

## Tried and ruled out
Taking the update with the accept-all flag, or from a coding agent: the owned sign-in service stays old while contracts move, and the project no longer compiles.

## Watch out
A project runs the update command of the version it already has, so a fix to that command only helps the upgrade after next. A fix to the skills copy helps at once, because it runs after the packages are raised. Rehearsing a release candidate needs the local registry to publish with an explicit tag and to pass older versions through from npm.

In the code: scripts/project/sync-skills.mjs, scripts/project/lib/update.mjs, scripts/lib/local-packages.mjs, docs/upgrading.md.
