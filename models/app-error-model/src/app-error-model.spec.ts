import { describe, expect, it } from "vitest";
import {
	appErrorDefinitions,
	internalServiceErrorMetadataSchema,
	rateLimitExceededErrorMetadataSchema,
	unauthenticatedReasonSchema,
	validationErrorMetadataSchema,
} from "./app-error-model";

describe("appErrorDefinitions", () => {
	it("defines only stable public error codes", () => {
		expect(Object.keys(appErrorDefinitions).sort()).toEqual([
			"INPUT_VALIDATION_ERROR",
			"INTERNAL_SERVICE_ERROR",
			"RATE_LIMIT_EXCEEDED",
			"RESOURCE_NOT_FOUND",
			"SYNTAX_ERROR",
			"USER_UNAUTHENTICATED",
			"USER_UNAUTHORIZED",
		]);
	});

	it("uses numeric HTTP status literals", () => {
		expect(Object.values(appErrorDefinitions).map(({ status }) => status)).toEqual([400, 500, 429, 404, 400, 401, 403]);
	});
});

describe("public error metadata schemas", () => {
	it("defaults validation issues to an empty array", () => {
		expect(validationErrorMetadataSchema.parse({})).toEqual({ issues: [] });
	});

	it("rejects unknown authentication causes", () => {
		expect(unauthenticatedReasonSchema.safeParse("database_unavailable").success).toBe(false);
	});

	it("strips diagnostic properties from internal service metadata", () => {
		expect(internalServiceErrorMetadataSchema.parse({ cause: "private", query: "private" })).toEqual({});
	});

	it("requires a cause on rate limit errors", () => {
		expect(rateLimitExceededErrorMetadataSchema.safeParse({}).success).toBe(false);
		expect(rateLimitExceededErrorMetadataSchema.parse({ cause: "too_many_requests" })).toEqual({ cause: "too_many_requests" });
	});
});
