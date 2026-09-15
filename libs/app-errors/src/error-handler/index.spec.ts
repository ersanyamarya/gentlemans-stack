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

	it("classifies JSON syntax errors", () => {
		const result = handleError(new SyntaxError("Unexpected token"));

		expect(result).toMatchObject({
			appErrorCode: "SYNTAX_ERROR",
			data: { cause: "Unexpected token" },
			errorMessage: "The request body could not be parsed as valid JSON.",
			errorName: "SyntaxError",
			httpStatus: 400,
			internalErrorCode: "SYNTAX_ERROR",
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
