import { ORPCError, ValidationError } from "@orpc/server";
import { MongoServerError } from "mongodb";
import { describe, expect, it } from "vitest";
import { AppError } from "../app-errors";
import { handleError } from ".";

describe("handleError", () => {
	it("classifies application errors without exposing private context", () => {
		const error = new AppError("RESOURCE_NOT_FOUND", { resource: "todo" }, { query: { id: "private-id" } });

		const result = handleError(error);

		expect(result).toMatchObject({
			appErrorCode: "RESOURCE_NOT_FOUND",
			data: { resource: "todo" },
			diagnosticContext: { query: { id: "private-id" } },
			errorMessage: "The requested resource could not be found.",
			errorName: "ResourceNotFoundError",
			httpStatus: 404,
			internalErrorCode: "RESOURCE_NOT_FOUND",
		});
		expect(result.data).not.toHaveProperty("query");
		expect(result.where).toEqual(expect.any(String));
	});

	it("maps MongoDB errors to public internal-service failures while retaining private diagnostics", () => {
		const error = new MongoServerError({ code: 11_000, errmsg: "duplicate key" });

		const result = handleError(error);

		expect(result).toMatchObject({
			appErrorCode: "INTERNAL_SERVICE_ERROR",
			data: {},
			diagnosticContext: { code: 11_000, errmsg: "duplicate key" },
			errorMessage: "An unexpected error occurred while processing the request.",
			errorName: "InternalServiceError",
			httpStatus: 500,
			internalErrorCode: "MONGO_DB_ERROR",
		});
	});

	it("passes a SYNTAX_ERROR raised for a malformed request body through with its cause", () => {
		const result = handleError(new AppError("SYNTAX_ERROR", { cause: "Unexpected token" }));

		expect(result).toMatchObject({
			appErrorCode: "SYNTAX_ERROR",
			data: { cause: "Unexpected token" },
			errorMessage: "The request body could not be parsed as valid JSON.",
			errorName: "SyntaxError",
			httpStatus: 400,
			internalErrorCode: "SYNTAX_ERROR",
		});
	});

	it("treats a SyntaxError thrown inside a procedure as an internal failure, not a bad request", () => {
		const result = handleError(new SyntaxError("Unexpected token in a stored document"));

		expect(result).toMatchObject({
			appErrorCode: "INTERNAL_SERVICE_ERROR",
			data: {},
			diagnosticContext: { cause: "Unexpected token in a stored document" },
			httpStatus: 500,
			internalErrorCode: "UNKNOWN_ERROR",
		});
	});

	it("reports input validation issues to the client", () => {
		const issues = [{ code: "invalid_type", expected: "string", message: "Invalid input", path: ["title"] }];
		const error = new ORPCError("BAD_REQUEST", { cause: new ValidationError({ issues, message: "Input validation failed" }) });

		expect(handleError(error)).toMatchObject({
			appErrorCode: "INPUT_VALIDATION_ERROR",
			data: { issues: [{ code: "invalid_type", message: "Invalid input", path: ["title"] }] },
			httpStatus: 400,
			internalErrorCode: "INPUT_VALIDATION_ERROR",
		});
	});

	it("keeps output validation issues private behind an internal-service failure", () => {
		const issues = [{ code: "invalid_type", expected: "string", message: "Invalid input", path: ["id"] }];
		const error = new ORPCError("INTERNAL_SERVER_ERROR", {
			cause: new ValidationError({ issues, message: "Output validation failed" }),
		});

		const result = handleError(error);

		expect(result).toMatchObject({
			appErrorCode: "INTERNAL_SERVICE_ERROR",
			data: {},
			diagnosticContext: { issues: [{ code: "invalid_type", message: "Invalid input", path: ["id"] }] },
			httpStatus: 500,
			internalErrorCode: "OUTPUT_VALIDATION_ERROR",
		});
	});

	it("keeps a misconfiguration's cause private: thrown as INTERNAL_SERVICE_ERROR with diagnostic context", () => {
		const error = new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent", path: "todo/create" });

		expect(handleError(error)).toMatchObject({
			appErrorCode: "INTERNAL_SERVICE_ERROR",
			data: {},
			diagnosticContext: { cause: "missing_rbac_intent", path: "todo/create" },
			errorMessage: "An unexpected error occurred while processing the request.",
			httpStatus: 500,
			internalErrorCode: "INTERNAL_SERVICE_ERROR",
		});
	});

	it("maps unknown values to a stable internal error without a stack location", () => {
		const result = handleError("unexpected value");

		expect(result).toEqual({
			appErrorCode: "INTERNAL_SERVICE_ERROR",
			data: {},
			diagnosticContext: { cause: "unexpected value" },
			errorMessage: "An unexpected error occurred while processing the request.",
			errorName: "InternalServiceError",
			httpStatus: 500,
			internalErrorCode: "UNKNOWN_ERROR",
			where: undefined,
		});
	});
});
