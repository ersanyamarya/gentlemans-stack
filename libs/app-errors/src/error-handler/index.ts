import { type AppErrorCode, appErrorDefinitions } from "@gentlemans-stack/app-error-model";
import { ORPCError, ValidationError } from "@orpc/server";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import { type AppError, isAppError } from "../app-errors";
import { extractWhereFromError } from "../utils";

export type InternalErrorCode = AppErrorCode | "MONGO_DB_ERROR" | "OUTPUT_VALIDATION_ERROR" | "UNKNOWN_ERROR";

export type ClassifiedError = {
	appErrorCode: AppErrorCode;
	data: Record<string, unknown>;
	diagnosticContext?: Record<string, unknown>;
	errorName: string;
	httpStatus: number;
	errorMessage: string;
	internalErrorCode: InternalErrorCode;
};

export type ErrorHandlerReturnType = ClassifiedError & {
	/** Server-side-only debugging aid (stack file:line); never forward this to a client response. */
	where: string | undefined;
};

export type AllowedError = {
	check: (error: unknown) => boolean;
	handle: (error: unknown) => ClassifiedError;
};

const buildAppErrorResult = (appError: AppError<AppErrorCode>): ClassifiedError => ({
	appErrorCode: appError.code,
	data: appError.metadata as Record<string, unknown>,
	diagnosticContext: appError.context,
	errorMessage: appError.message,
	errorName: appError.name,
	httpStatus: appError.status,
	internalErrorCode: appError.code,
});

const validationIssues = (zodError: z.ZodError) =>
	zodError.issues.map((issue) => ({
		code: issue.code,
		message: issue.message,
		path: issue.path.map((path) => String(path)),
	}));

const buildInputValidationErrorResult = (zodError: z.ZodError): ClassifiedError => {
	const definition = appErrorDefinitions.INPUT_VALIDATION_ERROR;
	return {
		appErrorCode: "INPUT_VALIDATION_ERROR",
		data: { issues: validationIssues(zodError) },
		errorMessage: z.prettifyError(zodError).replace(/\n/g, " "),
		errorName: definition.name,
		httpStatus: definition.status,
		internalErrorCode: "INPUT_VALIDATION_ERROR",
	};
};

const buildInternalErrorResult = (
	internalErrorCode: Extract<InternalErrorCode, "MONGO_DB_ERROR" | "OUTPUT_VALIDATION_ERROR" | "UNKNOWN_ERROR">,
	diagnosticContext: Record<string, unknown>
): ClassifiedError => {
	const definition = appErrorDefinitions.INTERNAL_SERVICE_ERROR;
	return {
		appErrorCode: "INTERNAL_SERVICE_ERROR",
		data: {},
		diagnosticContext,
		errorMessage: definition.description,
		errorName: definition.name,
		httpStatus: definition.status,
		internalErrorCode,
	};
};

export const allowedErrors: AllowedError[] = [
	{
		check: isAppError,
		handle: (error: unknown): ClassifiedError => buildAppErrorResult(error as AppError<AppErrorCode>),
	},
	{
		check: (error: unknown) => error instanceof ORPCError && error.cause instanceof ValidationError,
		handle: (error: unknown): ClassifiedError => {
			if (error instanceof ORPCError) {
				const cause = error.cause as ValidationError;
				const zodError = new z.ZodError(cause.issues as z.core.$ZodIssue[]);
				if (error.code === "BAD_REQUEST") {
					return buildInputValidationErrorResult(zodError);
				}
				if (error.code === "INTERNAL_SERVER_ERROR") {
					return buildInternalErrorResult("OUTPUT_VALIDATION_ERROR", {
						issues: validationIssues(zodError),
						validationMessage: z.prettifyError(zodError).replace(/\n/g, " "),
					});
				}
			}
			return buildInternalErrorResult("OUTPUT_VALIDATION_ERROR", { issues: [] });
		},
	},
	{
		check: (error: unknown) => error instanceof MongoServerError,
		handle: (error: unknown): ClassifiedError => {
			const mongoError = error as MongoServerError;
			return buildInternalErrorResult("MONGO_DB_ERROR", {
				code: mongoError.code,
				errmsg: mongoError.errorResponse?.errmsg ?? mongoError.message,
			});
		},
	},
	{
		check: (error: unknown) => error instanceof SyntaxError,
		handle: (error: unknown): ClassifiedError => {
			const syntaxError = error as SyntaxError;
			const definition = appErrorDefinitions.SYNTAX_ERROR;
			return {
				appErrorCode: "SYNTAX_ERROR",
				data: {
					cause: syntaxError.message,
				},
				errorMessage: definition.description,
				errorName: definition.name,
				httpStatus: definition.status,
				internalErrorCode: "SYNTAX_ERROR",
			};
		},
	},
];

const buildUnknownErrorResult = (error: unknown): ClassifiedError =>
	buildInternalErrorResult("UNKNOWN_ERROR", { cause: error instanceof Error ? error.message : String(error) });

export const handleError = (error: unknown): ErrorHandlerReturnType => {
	if (!error || error instanceof Error === false) {
		return { ...buildUnknownErrorResult(error), where: undefined };
	}

	const where = extractWhereFromError(error);

	for (const allowedError of allowedErrors) {
		if (allowedError.check(error)) {
			return { ...allowedError.handle(error), where };
		}
	}

	return { ...buildUnknownErrorResult(error), where };
};
