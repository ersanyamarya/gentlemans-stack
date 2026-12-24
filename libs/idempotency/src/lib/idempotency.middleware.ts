import { createHash } from "node:crypto";
import { os } from "@orpc/server";
import type { IdempotencyRecord, IdempotencyStore } from "./idempotency-store.js";

export const IDEMPOTENCY_KEY_HEADER = "idempotency-key";
const MAX_KEY_LENGTH = 255;
/** How long a claim blocks retries if the process dies before it can save or release. */
const PENDING_TTL_MS = 60_000;
const RESULT_TTL_MS = 86_400_000;

export type IdempotencyMeta = Readonly<{
	/** The procedure replays its first response when a call repeats an `Idempotency-Key`. */
	idempotent?: boolean;
}>;

export type IdempotencyContext = {
	headers: Record<string, string | undefined>;
	logger: {
		warn: (message: string, fields?: Record<string, unknown>) => void;
	};
};

export type IdempotencyRefusal = "idempotency_key_invalid" | "idempotency_key_reused" | "request_in_progress";

export type IdempotencyMiddlewareOptions<TContext extends IdempotencyContext> = Readonly<{
	/** Builds the error for a refused call, so the caller can use its own error machinery. */
	createError: (refusal: IdempotencyRefusal) => Error;
	/** `closed` (the default) refuses the call when the store is down. `open` runs it unprotected, so a retry can run it twice. */
	onStoreFailure?: "closed" | "open";
	/** Who owns the key, such as the user id. Two subjects never see each other's responses. */
	resolveSubject: (context: TContext) => string;
	store: IdempotencyStore;
}>;

const sortKeys = (_key: string, value: unknown): unknown =>
	value && typeof value === "object" && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
		: value;

const fingerprintOf = (input: unknown): string =>
	createHash("sha256")
		// A procedure without input passes undefined, which JSON.stringify does not turn into a string.
		.update(JSON.stringify(input ?? null, sortKeys))
		.digest("hex");

/**
 * Runs an `idempotent` procedure once per `Idempotency-Key` and replays the saved response after that. A call without the header
 * passes through. A store failure refuses the call unless `onStoreFailure` is `open`. Attach it after authentication and permission checks, so a saved response
 * never skips them.
 */
export const createIdempotencyMiddleware = <TContext extends IdempotencyContext>({
	createError,
	onStoreFailure = "closed",
	resolveSubject,
	store,
}: IdempotencyMiddlewareOptions<TContext>) => {
	/** The saved response of an earlier call with this key, or a refusal. */
	const replayOf = (existing: IdempotencyRecord, fingerprint: string): unknown => {
		if (existing.fingerprint !== fingerprint) {
			throw createError("idempotency_key_reused");
		}
		if (!existing.done) {
			throw createError("request_in_progress");
		}
		return existing.output;
	};

	return os
		.$context<TContext>()
		.$meta<IdempotencyMeta>({})
		.middleware(async ({ context, next, path, procedure }, input, output) => {
			const header = context.headers[IDEMPOTENCY_KEY_HEADER];
			if (!(procedure["~orpc"].meta.idempotent && header !== undefined)) {
				return next();
			}
			if (header.length === 0 || header.length > MAX_KEY_LENGTH) {
				throw createError("idempotency_key_invalid");
			}

			const procedurePath = path.join("/");
			const key = JSON.stringify([procedurePath, resolveSubject(context), header]);
			const fingerprint = fingerprintOf(input);
			const logFailure = (message: string) => (error: unknown) => context.logger.warn(message, { error, path: procedurePath });
			let existing: IdempotencyRecord | undefined;
			try {
				existing = await store.claim(key, { done: false, fingerprint }, PENDING_TTL_MS);
			} catch (error) {
				if (onStoreFailure === "closed") {
					throw error;
				}
				logFailure("Idempotency store failed; running the call unprotected")(error);
				return next();
			}
			if (existing) {
				return output(replayOf(existing, fingerprint) as never);
			}

			let result: Awaited<ReturnType<typeof next>>;
			try {
				result = await next();
			} catch (error) {
				// The handler's error matters more than a failed release; the claim then expires on its own.
				await store.release(key).catch(logFailure("Could not release an idempotency key"));
				throw error;
			}
			const record: IdempotencyRecord = { done: true, fingerprint, output: result.output };
			// The work is done, so a failed save must not turn success into an error the client would retry.
			await store.save(key, record, RESULT_TTL_MS).catch(logFailure("Could not save an idempotent response"));
			return result;
		});
};
