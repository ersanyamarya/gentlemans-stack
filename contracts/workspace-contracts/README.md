# @gentlemans-stack/workspace-contracts

oRPC contract for **workspace**: the typed request/response surface a service implements and clients call against.

## What's in here

| File | Exports |
| --- | --- |
| workspace.contract.ts | workspaceContract |

## API

`workspaceContract = { invitations: { accept, create, list, revoke }, members: { list, remove, setRole }, workspaces: { create,
delete, get, listMine, transferOwner, update } }`.
Every workspace-scoped procedure takes `workspaceId` and declares an `intent` in its meta (`WorkspaceContractMeta`), which
`createRequireIntent` in `libs/auth` checks against `ROLE_INTENTS` in `workspace-model`. `create` and `listMine` have no
intent: signing in is enough. `setRole` accepts `admin`, `member` or `viewer` only; ownership moves through `transferOwner`.
`create` carries a `rateLimit` meta. The service implementing it is `services/iam-service`.

### Invitations

| Procedure | Route | Intent | Input | Output |
| --- | --- | --- | --- | --- |
| `invitations.create` | `POST /workspaces/{workspaceId}/invitations` | `member:invite` | `{ email, role, workspaceId }`, `role` from `invitableRoleSchema` (`admin`, `member`, `viewer`) | `CreatedWorkspaceInvitation`: the `WorkspaceInvitation` plus `token`, returned only here |
| `invitations.list` | `GET /workspaces/{workspaceId}/invitations` | `member:invite` | `{ workspaceId }` | pending `WorkspaceInvitation[]` (unused, unrevoked, unexpired), oldest first |
| `invitations.revoke` | `DELETE /workspaces/{workspaceId}/invitations/{invitationId}` | `member:invite` | `{ invitationId, workspaceId }` | the revoked `WorkspaceInvitation`; 404 when it is not pending in that workspace |
| `invitations.accept` | `POST /invitations/accept` | none (sign-in only) | `{ token }` in the body, never the path | the joined `Workspace` |

`create` and `accept` carry a `rateLimit` meta. The token (`InvitationToken`) is 43 base64url characters. Accept
refusals: an unknown token or a deleted workspace is `RESOURCE_NOT_FOUND` (`resource: "invitation"` or `"workspace"`);
another signed-in email is `USER_UNAUTHORIZED` `email_mismatch`; `RESOURCE_CONFLICT` with `invite_expired` or
`invite_used` (used or revoked; `resource: "invitation"`), or `already_member` (`resource: "workspace"`).

## Complete the contract

1. Generate or update `models/workspace-model`, then compose its portable schemas into this contract.
2. Add the remaining procedures the resource needs (create, list, update, delete, ...), each with `.route(...)`, `.input(...)`, and `.output(...)`.
3. Implement the contract's router in the consuming service's composition root.
