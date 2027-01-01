---
title: Errors
description: How a thrown error becomes one public code the client can act on, while the real cause stays in the log.
---

# Errors

## What it does

A client only ever sees an error from one typed list, with a status and a small typed `data` object. The real cause of a
failure, such as a database message or a stack, goes to the log with the request's trace id and never to the client.

## How it works

![A thrown error is classified by handleError: the full record goes to the log, and only the public code, status and data go to the client](diagrams/error-path.svg)

1. Code throws on purpose with `new AppError(code, metadata, context)`. `metadata` is public and checked against the
   code's schema; `context` is private.
2. Anything else is thrown by a library, the database driver or oRPC's own validation.
3. `handleError` in `libs/app-errors` classifies the value: an `AppError` keeps its code, an input validation failure
   becomes `INPUT_VALIDATION_ERROR`, and a database, output validation or unknown failure becomes
   `INTERNAL_SERVICE_ERROR` with empty `data`.
4. `libs/server-setup` logs the whole record with the request logger and sends only the public part.

| Code | Status | When |
| --- | --- | --- |
| `INPUT_VALIDATION_ERROR` | 400 | The input fails its schema; `data.issues` lists why |
| `SYNTAX_ERROR` | 400 | The body is not JSON |
| `USER_UNAUTHENTICATED` | 401 | No valid session or token |
| `USER_UNAUTHORIZED` | 403 | The caller's role does not allow the intent, the invite is for another address (`email_mismatch`), or the caller's address is not verified yet (`email_unverified`) |
| `RESOURCE_NOT_FOUND` | 404 | The thing asked for does not exist for this caller |
| `RESOURCE_CONFLICT` | 409 | The change clashes with current state, such as removing the last owner |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many calls from one client |
| `INTERNAL_SERVICE_ERROR` | 500 | Anything the caller cannot fix |

The `cause` of `USER_UNAUTHORIZED` and `RESOURCE_CONFLICT` is an open string, so a product adds its own causes without changing
the shared model.

Causes of `RESOURCE_CONFLICT` for a write that is sent again or comes from an old read, and what a client does:

| Cause | When | The client |
| --- | --- | --- |
| `version_outdated` | The `version` sent is not the record's | Reads the record again and tells the person. It never retries by itself |
| `request_in_progress` | The first call with this `Idempotency-Key` still runs | Retries later with the same key |
| `idempotency_key_reused`, `idempotency_key_invalid` | A key was sent with other input, or is not usable | Stops and reports: a bug in the client |

Causes for deleting and restoring an account:

| Code | Cause | The client |
| --- | --- | --- |
| `USER_UNAUTHORIZED` | `fresh_sign_in_required` | Asks the person to sign in again, then repeats the call |
| `USER_UNAUTHORIZED` | `impersonating` | Stops: only the person can delete their account |
| `RESOURCE_CONFLICT` | `new_owner_required` | Lets the person name a new owner for each such workspace |
| `RESOURCE_CONFLICT` | `account_not_restorable` | Says that it is too late, or that the account is not deleted |

After no answer, a 5xx or a 429, a client retries with the same key.

## Why it's this way

- A public code exists only for a failure the client can act on. A client cannot fix a database outage, so it gets 500
  and the operator gets the detail in the log.
- Codes come from one typed list, so a misspelled code does not compile and every client handles the same set.
- A contract declares which errors each procedure can return, so the OpenAPI document and the typed client list them too.

## In the code

- `models/app-error-model/src/app-error-model.ts` defines each public code, its status and its `data` schema.
- `libs/app-errors` holds `AppError` and `handleError`; its [README](../libs/app-errors/README.md) has the full
  classification table.
- `libs/contract-kit/src/errors.ts` declares error sets for contracts, such as `commonContractErrors` and
  `resourceNotFoundContractError`.
- `libs/server-setup/src/lib/orpc-server.ts` is the one place a thrown value is logged and sent.
- `/api/auth/*` responses come from Better Auth's own error types, not the typed error list.

## Rules

- Throw `AppError` with a code from the list; never throw or compare a string such as `"not_found"`.
- Never put a driver message in `metadata`. Put the detail in `context`, which is logged.
- Add a new public code only when a client will act on it differently from every existing one.
- `libs/app-errors` is backend only; contracts and clients import `models/app-error-model`.
