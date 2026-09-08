import { ORPCError, ValidationError } from "@orpc/server";
import { MongoServerError } from "mongodb";
import { z } from "zod";
import { type AppError, isAppError } from "../app-errors";
import { type AppErrorCodes, appErrorCodes } from "../app-errors/codes";
import { extractWhereFromError } from "../utils";

export type ClassifiedError = {
	errorName: string;
	httpStatus: number;
	errorMessage: string;
	appErrorCode: AppErrorCodes;
	data?: Record<string, unknown>;
};

export type ErrorHandlerReturnType = ClassifiedError & {
	/** Server-side-only debugging aid (stack file:line); never forward this to a client response. */
	where: string | undefined;
};

export type AllowedError = {
	check: (error: unknown) => boolean;
	handle: (error: unknown) => ClassifiedError;
};

const buildAppErrorResult = (appError: AppError<AppErrorCodes>): ClassifiedError => ({
	appErrorCode: appError.code,
	data: appError.metadata as Record<string, unknown>,
	errorMessage: appError.message,
	errorName: appError.name,
	httpStatus: appError.status,
});

const buildValidationErrorResult = (
	appErrorCode: "INPUT_VALIDATION_ERROR" | "OUTPUT_VALIDATION_ERROR",
	zodError: z.ZodError
): ClassifiedError => {
	const definition = appErrorCodes[appErrorCode];
	return {
		appErrorCode,
		data: {
			issues: zodError.issues.map((issue) => ({
				code: issue.code,
				message: issue.message,
				path: issue.path.map((path) => String(path)),
			})),
		},
		errorMessage: z.prettifyError(zodError).replace(/\n/g, " "),
		errorName: definition.name,
		httpStatus: definition.status,
	};
};

export const allowedErrors: AllowedError[] = [
	{
		check: isAppError,
		handle: (error: unknown): ClassifiedError => buildAppErrorResult(error as AppError<AppErrorCodes>),
	},
	{
		check: (error: unknown) => error instanceof ORPCError && error.cause instanceof ValidationError,
		handle: (error: unknown): ClassifiedError => {
			if (error instanceof ORPCError) {
				const cause = error.cause as ValidationError;
				const zodError = new z.ZodError(cause.issues as z.core.$ZodIssue[]);
				if (error.code === "BAD_REQUEST") {
					return buildValidationErrorResult("INPUT_VALIDATION_ERROR", zodError);
				}
				if (error.code === "INTERNAL_SERVER_ERROR") {
					return buildValidationErrorResult("OUTPUT_VALIDATION_ERROR", zodError);
				}
			}
			return {
				appErrorCode: "OUTPUT_VALIDATION_ERROR",
				data: { issues: [] },
				errorMessage: appErrorCodes.OUTPUT_VALIDATION_ERROR.description,
				errorName: appErrorCodes.OUTPUT_VALIDATION_ERROR.name,
				httpStatus: appErrorCodes.OUTPUT_VALIDATION_ERROR.status,
			};
		},
	},
	{
		check: (error: unknown) => error instanceof MongoServerError,
		handle: (error: unknown): ClassifiedError => {
			const mongoError = error as MongoServerError;
			const definition = appErrorCodes.MONGO_DB_ERROR;
			return {
				appErrorCode: "MONGO_DB_ERROR",
				data: {
					code: mongoError.code,
					errmsg: mongoError.errorResponse?.errmsg ?? mongoError.message,
				},
				errorMessage: mongoError.message,
				errorName: definition.name,
				httpStatus: definition.status,
			};
		},
	},
	{
		check: (error: unknown) => error instanceof SyntaxError,
		handle: (error: unknown): ClassifiedError => {
			const syntaxError = error as SyntaxError;
			const definition = appErrorCodes.SYNTAX_ERROR;
			return {
				appErrorCode: "SYNTAX_ERROR",
				data: {
					cause: syntaxError.message,
				},
				errorMessage: syntaxError.message,
				errorName: definition.name,
				httpStatus: definition.status,
			};
		},
	},
];

const buildUnknownErrorResult = (error: unknown): ClassifiedError => {
	const definition = appErrorCodes.UNKNOWN_ERROR;
	return {
		appErrorCode: "UNKNOWN_ERROR",
		data: {
			cause: error instanceof Error ? error.message : String(error),
		},
		errorMessage: definition.description,
		errorName: definition.name,
		httpStatus: definition.status,
	};
};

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
