import { describe, expect, it } from "vitest";
import {
	appErrorDefinitions,
	internalServiceErrorMetadataSchema,
	rateLimitExceededErrorMetadataSchema,
	resourceConflictErrorMetadataSchema,
	resourceConflictReasonSchema,
	unauthenticatedReasonSchema,
	unauthorizedErrorMetadataSchema,
	unauthorizedReasonSchema,
	validationErrorMetadataSchema,
} from "./app-error-model";

describe("appErrorDefinitions", () => {
	it("defines only stable public error codes", () => {
		expect(Object.keys(appErrorDefinitions).sort()).toEqual([
			"INPUT_VALIDATION_ERROR",
			"INTERNAL_SERVICE_ERROR",
			"RATE_LIMIT_EXCEEDED",
			"RESOURCE_CONFLICT",
			"RESOURCE_NOT_FOUND",
			"SYNTAX_ERROR",
			"USER_UNAUTHENTICATED",
			"USER_UNAUTHORIZED",
		]);
	});

	it("uses numeric HTTP status literals", () => {
		expect(Object.values(appErrorDefinitions).map(({ status }) => status)).toEqual([400, 500, 429, 409, 404, 400, 401, 403]);
	});
});

describe("public error metadata schemas", () => {
	it("defaults validation issues to an empty array", () => {
		expect(validationErrorMetadataSchema.parse({})).toEqual({ issues: [] });
	});

	it("rejects unknown authentication causes", () => {
		expect(unauthenticatedReasonSchema.safeParse("database_unavailable").success).toBe(false);
	});

	it("accepts the workspace authorization causes and rejects unknown ones", () => {
		for (const cause of ["email_mismatch", "insufficient_role", "not_a_member"]) {
			expect(unauthorizedReasonSchema.safeParse(cause).success).toBe(true);
		}
		expect(unauthorizedReasonSchema.safeParse("database_unavailable").success).toBe(false);
	});

	it("takes the stack's causes and a product's own on an unauthorized error, but only as a string", () => {
		for (const cause of [...unauthorizedReasonSchema.options, "plan_limit"]) {
			expect(unauthorizedErrorMetadataSchema.parse({ cause })).toEqual({ cause });
		}
		expect(unauthorizedErrorMetadataSchema.safeParse({ cause: 1 }).success).toBe(false);
		expect(unauthorizedErrorMetadataSchema.safeParse({}).success).toBe(false);
	});

	it("strips diagnostic properties from internal service metadata", () => {
		expect(internalServiceErrorMetadataSchema.parse({ cause: "private", query: "private" })).toEqual({});
	});

	it("requires a cause on rate limit errors", () => {
		expect(rateLimitExceededErrorMetadataSchema.safeParse({}).success).toBe(false);
		expect(rateLimitExceededErrorMetadataSchema.parse({ cause: "too_many_requests" })).toEqual({ cause: "too_many_requests" });
	});

	it("names the workspace and invitation conflict causes and rejects unknown ones", () => {
		expect(resourceConflictReasonSchema.options).toEqual([
			"account_not_restorable",
			"already_member",
			"already_owner",
			"idempotency_key_invalid",
			"idempotency_key_reused",
			"invite_expired",
			"invite_used",
			"last_owner",
			"new_owner_required",
			"request_in_progress",
			"version_outdated",
		]);
		expect(resourceConflictReasonSchema.safeParse("database_unavailable").success).toBe(false);
	});

	it("requires a cause and a resource on conflict errors", () => {
		expect(resourceConflictErrorMetadataSchema.safeParse({ cause: "already_full" }).success).toBe(false);
		expect(resourceConflictErrorMetadataSchema.parse({ cause: "already_full", resource: "todo" })).toEqual({
			cause: "already_full",
			resource: "todo",
		});
	});
});
