---
title: Principles
description: The ideas the stack is built on, from its philosophy and SOLID to data correctness and the anti-patterns it avoids.
status: verified
---

# Principles

These pages say what the stack believes and show where the code proves it. Every example names a file. If a claim has no
file behind it, it is not here. The philosophy paragraphs are a draft for the maintainer to correct.

## How to use these pages when refactoring

Read the entry for the area you are changing before you edit. Each entry has a rule, the place in the repo that shows it,
and a way to spot a violation. After the change, read the entries again and ask whether your diff breaks any rule.

- [Code design](code-design.md): SOLID, DRY, YAGNI, layering, composition, and ports and adapters.
- [Data and correctness](correctness.md): transactions, idempotency, fail-fast configuration and least privilege.
- [Anti-patterns](anti-patterns.md): the quick list of things a reviewer should push back on.

Why each library was picked is on the [stack page](stack.md), and the layer map is in [layers](layers.md).

## Philosophy

### Highly opinionated

The stack is a boilerplate with one answer for each choice, not a menu. There is one logging library, one test runner, one
form stack and one package manager. If a project disagrees with a choice, the argument happens in the stack, not as a
per-project override. That is why shared lint and format config is kept identical across projects and changed only in the
stack (see Conventions in [AGENTS.md](../AGENTS.md)).

### API first and contract first

The contract comes before the handler. Each service has a `contracts/<name>-contracts` package, and the server handler is
written against it. `services/todo-service/src/lib/create-app.ts` builds its router with `implement(todoContract)`, so a
handler that does not match the contract in `contracts/todo-contracts/src/todo.contract.ts` fails to compile. The contract
composes schemas from `models/todo-model`, so the shapes are written once.

### RPC for our own clients and OpenAPI for everyone else

Our own TypeScript clients call typed oRPC endpoints under `/rpc`. Everyone else gets a generated OpenAPI document and
plain HTTP under `/api`. Both are served from the same router: `libs/server-setup/src/lib/orpc-server.ts` creates an
`RPCHandler` and an `OpenAPIHandler` for it. The OpenAPI document is not written by hand. `.meta({ id })` on a model schema
names its component, and `services/todo-service/src/lib/openapi-schemas.ts` lists which schemas become components. The web
app calls the API through oRPC in `apps/todo-ui/src/lib/orpc.ts`.

### AI native

The repo is set up so an AI agent needs little context and makes few wrong guesses.

- `AGENTS.md` holds the rules an agent must follow, and `CLAUDE.md` imports it.
- `.claude/skills` holds one skill per recurring task, for example `api-endpoints`, `form-builder` and
  `domain-repository-tests`.
- Generators in `tools/nx-plugin/generators` create new packages, so an agent runs a generator and does not copy code.
- A code graph is preferred over grep. AGENTS.md says to use one when installed, and `.trail/` holds the trail index and
  saved learnings. `fallow` checks layer boundaries.
- Packages are small and each has one job, which keeps the context an agent needs for a change short.
