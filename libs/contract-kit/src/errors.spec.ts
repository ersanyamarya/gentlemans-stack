import { appErrorDefinitions } from "@gentlemans-stack/app-error-model";
import { describe, expect, it } from "vitest";
import {
	appErrorOpenApiCommonSchemas,
	authenticationContractErrors,
	commonContractErrors,
	defineContractErrors,
	resourceNotFoundContractError,
	transportContractErrors,
} from "./errors";

describe("defineContractErrors", () => {
	it("derives contract declarations from canonical public definitions", () => {
		const errors = defineContractErrors("RESOURCE_NOT_FOUND");

		expect(errors.RESOURCE_NOT_FOUND).toEqual({
			data: appErrorDefinitions.RESOURCE_NOT_FOUND.metadata,
			message: appErrorDefinitions.RESOURCE_NOT_FOUND.description,
			status: 404,
		});
	});
});

describe("shared contract error sets", () => {
	it("separates transport, authentication, and resource errors", () => {
		expect(Object.keys(transportContractErrors)).toEqual(["INPUT_VALIDATION_ERROR", "INTERNAL_SERVICE_ERROR", "SYNTAX_ERROR"]);
		expect(Object.keys(authenticationContractErrors)).toEqual(["USER_UNAUTHENTICATED", "USER_UNAUTHORIZED"]);
		expect(Object.keys(commonContractErrors).sort()).toEqual([
			"INPUT_VALIDATION_ERROR",
			"INTERNAL_SERVICE_ERROR",
			"SYNTAX_ERROR",
			"USER_UNAUTHENTICATED",
			"USER_UNAUTHORIZED",
		]);
		expect(Object.keys(resourceNotFoundContractError)).toEqual(["RESOURCE_NOT_FOUND"]);
	});

	it("registers every referenced OpenAPI metadata schema", () => {
		expect(Object.keys(appErrorOpenApiCommonSchemas).sort()).toEqual([
			"InternalServiceErrorMetadata",
			"ResourceNotFoundErrorMetadata",
			"SyntaxErrorMetadata",
			"UnauthenticatedErrorMetadata",
			"UnauthenticatedReason",
			"UnauthorizedErrorMetadata",
			"UnauthorizedReason",
			"ValidationErrorMetadata",
			"ValidationIssue",
		]);
	});
});
