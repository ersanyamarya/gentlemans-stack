# workspace-model

Browser-safe runtime schemas and inferred types for the portable workspace representation.

This package may be shared by contracts, domains, services, and clients. Keep persistence, transport, and Node-only dependencies out of it.

## API

| Export | What it is |
| --- | --- |
| `workspaceSchema`, `Workspace` | `{ createdAt, id, members, name, version }`; `members` is `[{ role, userId }]`, one entry per user. `version` counts changes to `name`. |
| `workspaceIdSchema` | A serialized MongoDB ObjectId (24 hex characters). |
| `workspaceRoleSchema`, `WorkspaceRole` | `owner`, `admin`, `member`, `viewer`. Separate from the platform roles (`admin`, `user`) that Better Auth manages. |
| `workspaceIntentSchema`, `WorkspaceIntent` | What a procedure needs: `todo:read`, `todo:create`, `todo:update`, `todo:complete`, `todo:delete`, `audit:read`, `member:list`, `member:invite`, `member:setRole`, `member:remove`, `workspace:update`, `workspace:delete`, `workspace:transferOwner`. |
| `ROLE_INTENTS`, `isRoleAllowed(intent, role)` | The policy table, frozen. |
| `invitationSchema`, `Invitation` | `{ createdAt, email, expiresAt, id, invitedBy, role, workspaceId }`. Public: never the token or its hash. |
| `invitationIdSchema` | A serialized MongoDB ObjectId (24 hex characters). |
| `invitableRoleSchema`, `INVITABLE_ROLES`, `InvitableRole` | `admin`, `member`, `viewer`: what an invite can grant, never `owner`. |
| `accountDeletionPreviewSchema`, `deletedAccountSchema`, `DeletedAccount` | What deleting an account would do to each workspace, and what the owner of a deleted account is told. |
| `ACCOUNT_RESTORE_MAX_DAYS` | 30, the longest restore period. |

## Role and intent table

| Intent | viewer | member | admin | owner |
| --- | :-: | :-: | :-: | :-: |
| `todo:read`, `member:list` | yes | yes | yes | yes |
| `todo:create`, `todo:update`, `todo:complete` | | yes | yes | yes |
| `todo:delete` | | own todos only | any | any |
| `member:invite`, `member:setRole`, `member:remove`, `workspace:update`, `audit:read` | | | yes | yes |
| `workspace:delete`, `workspace:transferOwner` | | | | yes |

`ROLE_INTENTS` lists `todo:delete` for members; the handler narrows it to todos they own (`ownerId`). A procedure
declares its intent in its contract `.meta({ intent })`, and `createRequireIntent` in `libs/auth` checks it against this
table with the caller's role in the request's workspace.

## Commands

```bash
pnpm nx run workspace-model:typecheck   # type-check the package
pnpm nx run workspace-model:test        # run the Vitest suite
```
