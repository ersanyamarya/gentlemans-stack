# @gentlemans-stack/workspace-contracts

oRPC contract for **workspace**: the typed request/response surface a service implements and clients call against.

## What's in here

| File | Exports |
| --- | --- |
| workspace.contract.ts | workspaceContract |

## API

`workspaceContract = { members: { list, remove, setRole }, workspaces: { create, delete, get, listMine, transferOwner, update } }`.
Every workspace-scoped procedure takes `workspaceId` and declares an `intent` in its meta (`WorkspaceContractMeta`), which
`createRequireIntent` in `libs/auth` checks against `ROLE_INTENTS` in `workspace-model`. `create` and `listMine` have no
intent: signing in is enough. `setRole` accepts `admin`, `member` or `viewer` only; ownership moves through `transferOwner`.
`create` carries a `rateLimit` meta. The service implementing it is `services/iam-service`.

## Complete the contract

1. Generate or update `models/workspace-model`, then compose its portable schemas into this contract.
2. Add the remaining procedures the resource needs (create, list, update, delete, ...), each with `.route(...)`, `.input(...)`, and `.output(...)`.
3. Implement the contract's router in the consuming service's composition root.
