---
type: llm
---

PASS if the test runs the real repository against an in-memory MongoDB (directly or through the repo's shared test helper) and checks the RESOURCE_NOT_FOUND error code.
FAIL if the test mocks Mongoose, the model or the repository, or only checks that something was thrown.
