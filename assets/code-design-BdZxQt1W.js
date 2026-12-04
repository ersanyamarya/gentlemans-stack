import{V as e}from"./index-YpN2v9y2.js";var t=e(),n={title:`Code design`,description:`SOLID, DRY, YAGNI, layering, composition and ports and adapters, each shown in a file of this repo.`,status:`verified`},r=e=>[{content:`Each entry has a rule, the place in the repo that shows it, and a way to spot a violation.`},{content:`SOLID`,id:`solid`},{content:`Single responsibility`,id:`single-responsibility`},{content:`Rule. A package does one job, and a file inside it does one part of that job.`},{content:"In this repo. `libs/rate-limit/src/lib` splits the work into `rate-limit-provider.ts` (the storage port),\n`rate-limiter.ts` (the limit logic) and `rate-limit.middleware.ts` (the oRPC glue). A `domains/*` package is a Mongoose\nschema and a repository, and the fallow `domains` zone in `.fallowrc.json` only lets it import foundation libs, models and\nother domains, so it cannot reach HTTP or contracts."},{content:`How to spot a violation. You need the word "and" to describe a package, a repository method also formats an HTTP response,
or a lib starts importing from a layer above it.`},{content:`Open/closed`,id:`openclosed`},{content:`Rule. Add behavior by adding a procedure or a middleware, not by editing code that already works.`},{content:"In this repo. In `services/todo-service/src/lib/create-app.ts` each cross-cutting concern is one `.use(...)` in a chain\n(rate limit, authenticate, audit, intent guard, trace, cache). Adding a new concern is one more line, and adding an\nendpoint is a new key in the router."},{content:'How to spot a violation. A change to one endpoint edits a shared function, or you add an `if (procedure === "x")` branch\nto a middleware that every procedure runs.'},{content:`Liskov substitution`,id:`liskov-substitution`},{content:`Rule. Any implementation of a port must behave as its type promises, so a caller never needs to know which one it got.`},{content:"In this repo. `libs/cache/src/lib/memory-cache-provider.ts` and `redis-cache-provider.ts` both return a `CacheProvider`\nand both validate TTLs with the same `assertValidCacheTtl`. For rate limits,\n`libs/rate-limit/src/lib/memory-rate-limit-provider.ts`, `redis-rate-limit-provider.ts` and\n`connectors/mongodb-connector/src/mongo-rate-limit-provider.ts` all return a `RateLimitProvider`. The service in\n`create-app.ts` never learns which one is behind its `rateLimiter`."},{content:`How to spot a violation. A caller checks which provider it has, a provider throws an error the others do not, or one
provider ignores part of the contract (for example a TTL).`},{content:`Interface segregation`,id:`interface-segregation`},{content:`Rule. A port has the fewest methods its callers need.`},{content:"In this repo. `AuthProvider` in `libs/auth/src/provider.ts` has one method, `verifyToken`. `RateLimitProvider` has one\nmethod, `hit`, and `RateLimiter` has one, `check` (both in `libs/rate-limit/src/lib/rate-limit-provider.ts`).\n`CacheProvider` stores strings, and `CacheStore` in `libs/cache/src/lib/cache-store.ts` adds JSON, tags and stats on top,\nso a provider author does not implement those."},{content:`How to spot a violation. An adapter has to implement methods it does not use, or a test double needs more than a few
lines.`},{content:`Dependency inversion`,id:`dependency-inversion`},{content:`Rule. High-level code receives what it needs and depends on a type, not on a concrete adapter.`},{content:"In this repo. `createTodoServiceApp` in `services/todo-service/src/lib/create-app.ts` takes `authProvider`, `cache` and\n`rateLimiter` as parameters. `services/todo-service/src/main.ts` is where the concrete ones are chosen and passed in."},{content:`How to spot a violation. A handler or lib imports a driver (ioredis, Mongoose, a cloud SDK) directly, or builds its own
client inside a function that should be given one.`},{content:`Other principles`,id:`other-principles`},{content:`DRY`,id:`dry`},{content:`Rule. A fact is written in one place and everything else is derived from it.`},{content:"In this repo. `models/todo-model/src/todo-model.ts` defines `todoSchema` once and exports its type with `z.infer`.\n`contracts/todo-contracts/src/todo.contract.ts` uses the same schema as procedure output, and\n`services/todo-service/src/lib/openapi-schemas.ts` turns it into an OpenAPI component. Forms are different on purpose: a\nform is rarely the API payload, so it keeps its own schema and reuses shared limits, for example `WORKSPACE_NAME_MAX_LENGTH`\nfrom `models/workspace-model/src/workspace-model.ts`, used in `apps/todo-ui/src/lib/form-schemas.ts`."},{content:`How to spot a violation. A type, a limit or an error code is written twice, or a hand-written interface mirrors a Zod
schema.`},{content:`YAGNI and KISS`,id:`yagni-and-kiss`},{content:`Rule. Build the least that works, and build it only when it is needed.`},{content:`In this repo. The checklist in "Implementation principles" in AGENTS.md runs from "does this need to
exist" to "the minimum that works". The backlog shows the rule at work: \`docs/backlog.md\` says BullMQ queues are planned
and that BullMQ is not a dependency, so no queue code exists yet.`},{content:`How to spot a violation. A flag, an option or an abstraction that has one caller, or code added for a feature that is only
on the roadmap.`},{content:`Separation of concerns and layering`,id:`separation-of-concerns-and-layering`},{content:`Rule. Dependencies point down the layers, and a layer never imports one above it.`},{content:"In this repo. The layers are in layers. `.fallowrc.json` defines a zone for each layer with the\nzones it may import, for example `domains` may use only `domains`, `foundation`, `models` and `standalone-libs`, and\n`boundary-violation` is set to `error`. `fallow architecture --boundaries` exits non-zero on a breach."},{content:`How to spot a violation. A model imports a lib, a domain imports a contract, or a lib imports a service. Run the fallow
boundary check after any change to imports.`},{content:`Composition over inheritance`,id:`composition-over-inheritance`},{content:`Rule. Build behavior by combining functions, not by extending classes.`},{content:"In this repo. The code is factory functions, `createX(deps) => ({ ...methods })`: `createTodoServiceApp`,\n`createMemoryCacheProvider` and `createRedisCacheProvider` are examples. Variation comes from passing a different\ndependency, as in the Liskov entry above."},{content:"How to spot a violation. A new `class`, an `extends`, a `this`, or a constructor that takes dependencies."},{content:`Ports and adapters`,id:`ports-and-adapters`},{content:`Rule. The core defines a port, and an adapter at the edge implements it.`},{content:"In this repo. `connectors/` holds the adapters to infrastructure. `libs/rate-limit` defines the `RateLimitProvider` port,\nand `connectors/mongodb-connector/src/mongo-rate-limit-provider.ts` is an adapter that implements it on MongoDB. The\nlib never imports the connector. `createRedisCacheProvider` in `libs/cache` is handed a connected client and does not\nown the connection."},{content:`How to spot a violation. A lib creates its own connection, or a connector imports a lib to reach into its internals
instead of implementing its port.`}],i=e=>[{depth:2,url:`#solid`,title:(0,t.jsx)(t.Fragment,{children:`SOLID`})},{depth:3,url:`#single-responsibility`,title:(0,t.jsx)(t.Fragment,{children:`Single responsibility`})},{depth:3,url:`#openclosed`,title:(0,t.jsx)(t.Fragment,{children:`Open/closed`})},{depth:3,url:`#liskov-substitution`,title:(0,t.jsx)(t.Fragment,{children:`Liskov substitution`})},{depth:3,url:`#interface-segregation`,title:(0,t.jsx)(t.Fragment,{children:`Interface segregation`})},{depth:3,url:`#dependency-inversion`,title:(0,t.jsx)(t.Fragment,{children:`Dependency inversion`})},{depth:2,url:`#other-principles`,title:(0,t.jsx)(t.Fragment,{children:`Other principles`})},{depth:3,url:`#dry`,title:(0,t.jsx)(t.Fragment,{children:`DRY`})},{depth:3,url:`#yagni-and-kiss`,title:(0,t.jsx)(t.Fragment,{children:`YAGNI and KISS`})},{depth:3,url:`#separation-of-concerns-and-layering`,title:(0,t.jsx)(t.Fragment,{children:`Separation of concerns and layering`})},{depth:3,url:`#composition-over-inheritance`,title:(0,t.jsx)(t.Fragment,{children:`Composition over inheritance`})},{depth:3,url:`#ports-and-adapters`,title:(0,t.jsx)(t.Fragment,{children:`Ports and adapters`})}];function a(e){let n={a:`a`,code:`code`,h2:`h2`,h3:`h3`,li:`li`,p:`p`,ul:`ul`,...e.components};return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)(n.p,{children:`Each entry has a rule, the place in the repo that shows it, and a way to spot a violation.`}),`
`,(0,t.jsx)(n.h2,{id:`solid`,children:`SOLID`}),`
`,(0,t.jsx)(n.h3,{id:`single-responsibility`,children:`Single responsibility`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. A package does one job, and a file inside it does one part of that job.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`libs/rate-limit/src/lib`}),` splits the work into `,(0,t.jsx)(n.code,{children:`rate-limit-provider.ts`}),` (the storage port),
`,(0,t.jsx)(n.code,{children:`rate-limiter.ts`}),` (the limit logic) and `,(0,t.jsx)(n.code,{children:`rate-limit.middleware.ts`}),` (the oRPC glue). A `,(0,t.jsx)(n.code,{children:`domains/*`}),` package is a Mongoose
schema and a repository, and the fallow `,(0,t.jsx)(n.code,{children:`domains`}),` zone in `,(0,t.jsx)(n.code,{children:`.fallowrc.json`}),` only lets it import foundation libs, models and
other domains, so it cannot reach HTTP or contracts.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. You need the word "and" to describe a package, a repository method also formats an HTTP response,
or a lib starts importing from a layer above it.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`openclosed`,children:`Open/closed`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Add behavior by adding a procedure or a middleware, not by editing code that already works.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. In `,(0,t.jsx)(n.code,{children:`services/todo-service/src/lib/create-app.ts`}),` each cross-cutting concern is one `,(0,t.jsx)(n.code,{children:`.use(...)`}),` in a chain
(rate limit, authenticate, audit, intent guard, trace, cache). Adding a new concern is one more line, and adding an
endpoint is a new key in the router.`]}),`
`,(0,t.jsxs)(n.li,{children:[`How to spot a violation. A change to one endpoint edits a shared function, or you add an `,(0,t.jsx)(n.code,{children:`if (procedure === "x")`}),` branch
to a middleware that every procedure runs.`]}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`liskov-substitution`,children:`Liskov substitution`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Any implementation of a port must behave as its type promises, so a caller never needs to know which one it got.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`libs/cache/src/lib/memory-cache-provider.ts`}),` and `,(0,t.jsx)(n.code,{children:`redis-cache-provider.ts`}),` both return a `,(0,t.jsx)(n.code,{children:`CacheProvider`}),`
and both validate TTLs with the same `,(0,t.jsx)(n.code,{children:`assertValidCacheTtl`}),`. For rate limits,
`,(0,t.jsx)(n.code,{children:`libs/rate-limit/src/lib/memory-rate-limit-provider.ts`}),`, `,(0,t.jsx)(n.code,{children:`redis-rate-limit-provider.ts`}),` and
`,(0,t.jsx)(n.code,{children:`connectors/mongodb-connector/src/mongo-rate-limit-provider.ts`}),` all return a `,(0,t.jsx)(n.code,{children:`RateLimitProvider`}),`. The service in
`,(0,t.jsx)(n.code,{children:`create-app.ts`}),` never learns which one is behind its `,(0,t.jsx)(n.code,{children:`rateLimiter`}),`.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A caller checks which provider it has, a provider throws an error the others do not, or one
provider ignores part of the contract (for example a TTL).`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`interface-segregation`,children:`Interface segregation`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. A port has the fewest methods its callers need.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`AuthProvider`}),` in `,(0,t.jsx)(n.code,{children:`libs/auth/src/provider.ts`}),` has one method, `,(0,t.jsx)(n.code,{children:`verifyToken`}),`. `,(0,t.jsx)(n.code,{children:`RateLimitProvider`}),` has one
method, `,(0,t.jsx)(n.code,{children:`hit`}),`, and `,(0,t.jsx)(n.code,{children:`RateLimiter`}),` has one, `,(0,t.jsx)(n.code,{children:`check`}),` (both in `,(0,t.jsx)(n.code,{children:`libs/rate-limit/src/lib/rate-limit-provider.ts`}),`).
`,(0,t.jsx)(n.code,{children:`CacheProvider`}),` stores strings, and `,(0,t.jsx)(n.code,{children:`CacheStore`}),` in `,(0,t.jsx)(n.code,{children:`libs/cache/src/lib/cache-store.ts`}),` adds JSON, tags and stats on top,
so a provider author does not implement those.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. An adapter has to implement methods it does not use, or a test double needs more than a few
lines.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`dependency-inversion`,children:`Dependency inversion`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. High-level code receives what it needs and depends on a type, not on a concrete adapter.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`createTodoServiceApp`}),` in `,(0,t.jsx)(n.code,{children:`services/todo-service/src/lib/create-app.ts`}),` takes `,(0,t.jsx)(n.code,{children:`authProvider`}),`, `,(0,t.jsx)(n.code,{children:`cache`}),` and
`,(0,t.jsx)(n.code,{children:`rateLimiter`}),` as parameters. `,(0,t.jsx)(n.code,{children:`services/todo-service/src/main.ts`}),` is where the concrete ones are chosen and passed in.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A handler or lib imports a driver (ioredis, Mongoose, a cloud SDK) directly, or builds its own
client inside a function that should be given one.`}),`
`]}),`
`,(0,t.jsx)(n.h2,{id:`other-principles`,children:`Other principles`}),`
`,(0,t.jsx)(n.h3,{id:`dry`,children:`DRY`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. A fact is written in one place and everything else is derived from it.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`models/todo-model/src/todo-model.ts`}),` defines `,(0,t.jsx)(n.code,{children:`todoSchema`}),` once and exports its type with `,(0,t.jsx)(n.code,{children:`z.infer`}),`.
`,(0,t.jsx)(n.code,{children:`contracts/todo-contracts/src/todo.contract.ts`}),` uses the same schema as procedure output, and
`,(0,t.jsx)(n.code,{children:`services/todo-service/src/lib/openapi-schemas.ts`}),` turns it into an OpenAPI component. Forms are different on purpose: a
form is rarely the API payload, so it keeps its own schema and reuses shared limits, for example `,(0,t.jsx)(n.code,{children:`WORKSPACE_NAME_MAX_LENGTH`}),`
from `,(0,t.jsx)(n.code,{children:`models/workspace-model/src/workspace-model.ts`}),`, used in `,(0,t.jsx)(n.code,{children:`apps/todo-ui/src/lib/form-schemas.ts`}),`.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A type, a limit or an error code is written twice, or a hand-written interface mirrors a Zod
schema.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`yagni-and-kiss`,children:`YAGNI and KISS`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Build the least that works, and build it only when it is needed.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. The checklist in "Implementation principles" in `,(0,t.jsx)(n.a,{href:`https://github.com/ersanyamarya/gentlemans-stack/blob/main/AGENTS.md`,children:`AGENTS.md`}),` runs from "does this need to
exist" to "the minimum that works". The backlog shows the rule at work: `,(0,t.jsx)(n.code,{children:`docs/backlog.md`}),` says BullMQ queues are planned
and that BullMQ is not a dependency, so no queue code exists yet.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A flag, an option or an abstraction that has one caller, or code added for a feature that is only
on the roadmap.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`separation-of-concerns-and-layering`,children:`Separation of concerns and layering`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Dependencies point down the layers, and a layer never imports one above it.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. The layers are in `,(0,t.jsx)(n.a,{href:`/docs/layers`,children:`layers`}),`. `,(0,t.jsx)(n.code,{children:`.fallowrc.json`}),` defines a zone for each layer with the
zones it may import, for example `,(0,t.jsx)(n.code,{children:`domains`}),` may use only `,(0,t.jsx)(n.code,{children:`domains`}),`, `,(0,t.jsx)(n.code,{children:`foundation`}),`, `,(0,t.jsx)(n.code,{children:`models`}),` and `,(0,t.jsx)(n.code,{children:`standalone-libs`}),`, and
`,(0,t.jsx)(n.code,{children:`boundary-violation`}),` is set to `,(0,t.jsx)(n.code,{children:`error`}),`. `,(0,t.jsx)(n.code,{children:`fallow architecture --boundaries`}),` exits non-zero on a breach.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A model imports a lib, a domain imports a contract, or a lib imports a service. Run the fallow
boundary check after any change to imports.`}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`composition-over-inheritance`,children:`Composition over inheritance`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Build behavior by combining functions, not by extending classes.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. The code is factory functions, `,(0,t.jsx)(n.code,{children:`createX(deps) => ({ ...methods })`}),`: `,(0,t.jsx)(n.code,{children:`createTodoServiceApp`}),`,
`,(0,t.jsx)(n.code,{children:`createMemoryCacheProvider`}),` and `,(0,t.jsx)(n.code,{children:`createRedisCacheProvider`}),` are examples. Variation comes from passing a different
dependency, as in the Liskov entry above.`]}),`
`,(0,t.jsxs)(n.li,{children:[`How to spot a violation. A new `,(0,t.jsx)(n.code,{children:`class`}),`, an `,(0,t.jsx)(n.code,{children:`extends`}),`, a `,(0,t.jsx)(n.code,{children:`this`}),`, or a constructor that takes dependencies.`]}),`
`]}),`
`,(0,t.jsx)(n.h3,{id:`ports-and-adapters`,children:`Ports and adapters`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. The core defines a port, and an adapter at the edge implements it.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`connectors/`}),` holds the adapters to infrastructure. `,(0,t.jsx)(n.code,{children:`libs/rate-limit`}),` defines the `,(0,t.jsx)(n.code,{children:`RateLimitProvider`}),` port,
and `,(0,t.jsx)(n.code,{children:`connectors/mongodb-connector/src/mongo-rate-limit-provider.ts`}),` is an adapter that implements it on MongoDB. The
lib never imports the connector. `,(0,t.jsx)(n.code,{children:`createRedisCacheProvider`}),` in `,(0,t.jsx)(n.code,{children:`libs/cache`}),` is handed a connected client and does not
own the connection.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A lib creates its own connection, or a connector imports a lib to reach into its internals
instead of implementing its port.`}),`
`]})]})}function o(e={}){let{wrapper:n}=e.components||{};return n?(0,t.jsx)(n,{...e,children:(0,t.jsx)(a,{...e})}):a(e)}export{o as default,n as frontmatter,r as structuredData,i as toc};