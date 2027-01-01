# workspace-contracts

oRPC contract for workspace: the typed request/response surface a service implements and clients call against.

## API

| File | Exports |
| --- | --- |
| workspace.contract.ts | workspaceContract |

`workspaceContract = { account: { getDeletion, requestDeletion, restore, revokeAppleAccess }, audit: { list }, invitations: { accept, acceptMine, create, list, listMine, revoke }, members: { list, remove, setRole }, workspaces: { create,
delete, get, listMine, transferOwner, update } }`.
Every workspace-scoped procedure takes `workspaceId` and declares an `intent` in its meta (`WorkspaceContractMeta`), which
`createRequireIntent` in `libs/auth` checks against `ROLE_INTENTS` in `workspace-model`. `create` and `listMine` have no
intent: signing in is enough. `setRole` accepts `admin`, `member` or `viewer` only; ownership moves through `transferOwner`.
`create` carries a `rateLimit` meta. `workspaces.create` and `workspaces.update` are `idempotent`: they replay the first
response for a repeated `Idempotency-Key`. `workspaces.update` requires the `version` that was read and `workspaces.delete`
accepts it; an old one is `RESOURCE_CONFLICT` with cause `version_outdated`. `audit.list` (`GET /workspaces/{workspaceId}/audit`, intent `audit:read`: owner and admin) takes `action?`, `actorId?`, `cursor?` and `limit` and returns a page of events without `context.ip`, `spanId` and `traceId` (`auditPageViewSchema`). A procedure that changes something also declares an `audit` meta beside `intent` (`audit: { action, changes?, target? }`, see `audit-domain`); the audit middleware reads it. The service implementing it is `services/iam-service`.

### Account

| Procedure | Route | Input | Output |
| --- | --- | --- | --- |
| `account.getDeletion` | `GET /account/deletion` | none | `{ restoreDays, workspaces: [{ id, name, outcome }] }` |
| `account.requestDeletion` | `POST /account/deletion` | `{ appleToken?, idToken? }` | `{ appleAccess, deletedAt, purgeAt, restoreToken? }` |
| `account.restore` | `POST /account/restore` | `{ restoreToken }` | `{ missingWorkspaces }` |
| `account.revokeAppleAccess` | `POST /account/deletion/apple-access` | `{ appleToken, idToken?, restoreToken }` | `{ appleAccess }` |

The last two need no session: a deleted account has none, so the restore token from the sign-in refusal is the proof.

### Invitations

| Procedure | Route | Intent | Input | Output |
| --- | --- | --- | --- | --- |
| `invitations.create` | `POST /workspaces/{workspaceId}/invitations` | `member:invite` | `{ email, role, workspaceId }`, `role` from `invitableRoleSchema` (`admin`, `member`, `viewer`) | `CreatedWorkspaceInvitation`: the `WorkspaceInvitation` plus `token`, returned only here |
| `invitations.list` | `GET /workspaces/{workspaceId}/invitations` | `member:invite` | `{ workspaceId }` | pending `WorkspaceInvitation[]` (unused, unrevoked, unexpired), oldest first |
| `invitations.revoke` | `DELETE /workspaces/{workspaceId}/invitations/{invitationId}` | `member:invite` | `{ invitationId, workspaceId }` | the revoked `WorkspaceInvitation`; 404 when it is not pending in that workspace |
| `invitations.accept` | `POST /invitations/accept` | none (sign-in only) | `{ token }` in the body, never the path | the joined `Workspace` |
| `invitations.listMine` | `GET /invitations/mine` | none (sign-in only) | none | the pending `MyWorkspaceInvitation`s addressed to the caller's email, each with `workspaceName` |
| `invitations.acceptMine` | `POST /invitations/{invitationId}/accept` | none (sign-in only) | `{ invitationId }` | the joined `Workspace`; the caller's email must match the invite's (`USER_UNAUTHORIZED` / `email_mismatch` otherwise) |

`create`, `accept` and `acceptMine` carry a `rateLimit` meta. The token (`InvitationToken`) is 43 base64url characters. Accept
refusals: an unknown token or a deleted workspace is `RESOURCE_NOT_FOUND` (`resource: "invitation"` or `"workspace"`);
another signed-in email is `USER_UNAUTHORIZED` `email_mismatch`; `RESOURCE_CONFLICT` with `invite_expired` or
`invite_used` (used or revoked; `resource: "invitation"`), or `already_member` (`resource: "workspace"`).

## Complete the contract

1. Generate or update `models/workspace-model`, then compose its portable schemas into this contract.
2. Add the remaining procedures the resource needs (create, list, update, delete, ...), each with `.route(...)`, `.input(...)`, and `.output(...)`.
3. Implement the contract's router in the consuming service's composition root.

## Commands

```bash
pnpm nx run workspace-contracts:typecheck   # type-check the package
```
