# @gentlemans-stack/app-error-model

Browser-safe public application error definitions shared by contracts, clients, and backend error handling.

The package exports canonical error codes, metadata schemas, descriptions, names, and numeric HTTP statuses. It has no backend runtime dependencies.

`RATE_LIMIT_EXCEEDED` (429) is returned when `@gentlemans-stack/rate-limit` refuses a call. Its metadata is `{ cause: string }` (`RateLimitExceededErrorMetadata`). The `Retry-After` header carries the wait time.
