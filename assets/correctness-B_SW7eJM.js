import{V as e}from"./index-YpN2v9y2.js";var t=e(),n={title:`Data and correctness`,description:`Transactions, idempotency, fail-fast configuration and least privilege: what the stack guarantees and what it does not yet.`,status:`verified`},r=e=>[{content:`What the stack guarantees about data and access, and the one guarantee it does not make yet.`},{content:`ACID`,id:`acid`},{content:`Rule. A change that must be atomic with another change runs in one transaction.`},{content:"In this repo. A role change or member removal and its audit row commit or abort together. The repository method in\n`domains/workspace-domain/src/workspace.repository.ts` runs the update through `runInTransaction` and calls an `audit`\nhook with the session. The hook type, `MemberAuditHook` in `domains/workspace-domain/src/audit-hook.ts`, says the hook must\nwrite only through that session. Accepting an invite works the same way in\n`domains/workspace-domain/src/invitation.repository.ts`: the user joins the workspace and the invite is marked used in one\ntransaction, and the audit row is part of it. MongoDB transactions need a replica set, which is why `LOCAL_INFRA/docker-compose.yml`\nstarts a single-node replica set."},{content:`How to spot a violation. Two writes that must agree are made one after the other with no session, or an audit write
happens outside the transaction it describes.`},{content:`Idempotency`,id:`idempotency`},{content:`This is not built. It is a backlog item, listed under "Backend" in \`docs/backlog.md\` as idempotency keys and optimistic
concurrency on mutating endpoints. The code has no idempotency keys today, so do not rely on idempotency in new code,
and do not describe an endpoint as safe to retry unless you have checked it.`},{content:`Fail-fast configuration`,id:`fail-fast-configuration`},{content:`Rule. Read the environment once, at start-up, through a schema, and stop if it is wrong.`},{content:"In this repo. `loadConfigFromEnv` in `libs/configuration/src/lib/configuration.ts` parses the environment with a Zod\nschema and throws an error that names each bad variable. `services/todo-service/src/main.ts` calls\n`loadTodoServiceConfig()` first, before it connects to anything."},{content:"How to spot a violation. `process.env` is read inside business logic, or a missing variable becomes a silent default that\nhides a deploy mistake."},{content:`Least privilege`,id:`least-privilege`},{content:`Rule. Each service and each user gets access to the data it needs and nothing more.`},{content:"In this repo. Better Auth's collections hold password hashes, and only `services/iam-service` reads them. `pnpm\ncheck:iam-boundary` runs `scripts/check-iam-boundary.mjs`, which fails when code outside that service names those\ncollections. `IAM_SERVICE_AUTH_DATABASE_NAME`, read in `services/iam-service/src/lib/config/index.ts`, puts them in their\nown database, so other services can be given a Mongo user with no access to it. When it is unset, everything shares one\ndatabase, as the IAM service README says."},{content:`How to spot a violation. A service reads another service's collections, or a Mongo user can reach more databases than its
service uses.`}],i=e=>[{depth:2,url:`#acid`,title:(0,t.jsx)(t.Fragment,{children:`ACID`})},{depth:2,url:`#idempotency`,title:(0,t.jsx)(t.Fragment,{children:`Idempotency`})},{depth:2,url:`#fail-fast-configuration`,title:(0,t.jsx)(t.Fragment,{children:`Fail-fast configuration`})},{depth:2,url:`#least-privilege`,title:(0,t.jsx)(t.Fragment,{children:`Least privilege`})}];function a(e){let n={a:`a`,code:`code`,h2:`h2`,li:`li`,p:`p`,ul:`ul`,...e.components};return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)(n.p,{children:`What the stack guarantees about data and access, and the one guarantee it does not make yet.`}),`
`,(0,t.jsx)(n.h2,{id:`acid`,children:`ACID`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. A change that must be atomic with another change runs in one transaction.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. A role change or member removal and its audit row commit or abort together. The repository method in
`,(0,t.jsx)(n.code,{children:`domains/workspace-domain/src/workspace.repository.ts`}),` runs the update through `,(0,t.jsx)(n.code,{children:`runInTransaction`}),` and calls an `,(0,t.jsx)(n.code,{children:`audit`}),`
hook with the session. The hook type, `,(0,t.jsx)(n.code,{children:`MemberAuditHook`}),` in `,(0,t.jsx)(n.code,{children:`domains/workspace-domain/src/audit-hook.ts`}),`, says the hook must
write only through that session. Accepting an invite works the same way in
`,(0,t.jsx)(n.code,{children:`domains/workspace-domain/src/invitation.repository.ts`}),`: the user joins the workspace and the invite is marked used in one
transaction, and the audit row is part of it. MongoDB transactions need a replica set, which is why `,(0,t.jsx)(n.code,{children:`LOCAL_INFRA/docker-compose.yml`}),`
starts a single-node replica set.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. Two writes that must agree are made one after the other with no session, or an audit write
happens outside the transaction it describes.`}),`
`]}),`
`,(0,t.jsx)(n.h2,{id:`idempotency`,children:`Idempotency`}),`
`,(0,t.jsxs)(n.p,{children:[`This is not built. It is a backlog item, listed under "Backend" in `,(0,t.jsx)(n.code,{children:`docs/backlog.md`}),` as idempotency keys and optimistic
concurrency on mutating endpoints. The code has no idempotency keys today, so do not rely on idempotency in new code,
and do not describe an endpoint as safe to retry unless you have checked it.`]}),`
`,(0,t.jsx)(n.h2,{id:`fail-fast-configuration`,children:`Fail-fast configuration`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Read the environment once, at start-up, through a schema, and stop if it is wrong.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. `,(0,t.jsx)(n.code,{children:`loadConfigFromEnv`}),` in `,(0,t.jsx)(n.code,{children:`libs/configuration/src/lib/configuration.ts`}),` parses the environment with a Zod
schema and throws an error that names each bad variable. `,(0,t.jsx)(n.code,{children:`services/todo-service/src/main.ts`}),` calls
`,(0,t.jsx)(n.code,{children:`loadTodoServiceConfig()`}),` first, before it connects to anything.`]}),`
`,(0,t.jsxs)(n.li,{children:[`How to spot a violation. `,(0,t.jsx)(n.code,{children:`process.env`}),` is read inside business logic, or a missing variable becomes a silent default that
hides a deploy mistake.`]}),`
`]}),`
`,(0,t.jsx)(n.h2,{id:`least-privilege`,children:`Least privilege`}),`
`,(0,t.jsxs)(n.ul,{children:[`
`,(0,t.jsx)(n.li,{children:`Rule. Each service and each user gets access to the data it needs and nothing more.`}),`
`,(0,t.jsxs)(n.li,{children:[`In this repo. Better Auth's collections hold password hashes, and only `,(0,t.jsx)(n.code,{children:`services/iam-service`}),` reads them. `,(0,t.jsx)(n.code,{children:`pnpm check:iam-boundary`}),` runs `,(0,t.jsx)(n.code,{children:`scripts/check-iam-boundary.mjs`}),`, which fails when code outside that service names those
collections. `,(0,t.jsx)(n.code,{children:`IAM_SERVICE_AUTH_DATABASE_NAME`}),`, read in `,(0,t.jsx)(n.code,{children:`services/iam-service/src/lib/config/index.ts`}),`, puts them in their
own database, so other services can be given a Mongo user with no access to it. When it is unset, everything shares one
database, as the `,(0,t.jsx)(n.a,{href:`/docs/reference/services/iam-service`,children:`IAM service README`}),` says.`]}),`
`,(0,t.jsx)(n.li,{children:`How to spot a violation. A service reads another service's collections, or a Mongo user can reach more databases than its
service uses.`}),`
`]})]})}function o(e={}){let{wrapper:n}=e.components||{};return n?(0,t.jsx)(n,{...e,children:(0,t.jsx)(a,{...e})}):a(e)}export{o as default,n as frontmatter,r as structuredData,i as toc};