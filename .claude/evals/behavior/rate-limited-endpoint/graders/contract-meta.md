---
type: llm
---

PASS if the limit is a rateLimit rule in the complete procedure's .meta(...) in the todo contract, rateLimitContractError is among that
procedure's errors, and something that runs after authentication resolves the user as the rule's subject. A second
createRateLimitMiddleware for this is correct.
FAIL if the limit is counted by hand in handler or repository code, rateLimitContractError is missing, or the rule names a user while
nothing resolves that subject.
