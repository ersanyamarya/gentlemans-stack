import httpStatusCodes from "http-status-codes";
import type z from "zod";
import type { ZodAny } from "zod";
import { type AppErrorCodes, appErrorCodes } from "./codes";

export type MetaDataForErrorCode<ErrorCode extends AppErrorCodes> = z.infer<
	ErrorCode extends AppErrorCodes ? (typeof appErrorCodes)[ErrorCode]["metadata"] : ZodAny
>;

export type AppErrorContext = Record<string, unknown>;

export type AppErrorMetadata<ErrorCode extends AppErrorCodes> = MetaDataForErrorCode<ErrorCode>;

export class AppError<ErrorCode extends AppErrorCodes> extends Error {
	readonly code: ErrorCode;
	readonly status: number;
	readonly context?: AppErrorContext;
	readonly metadata: AppErrorMetadata<ErrorCode>;

	constructor(code: ErrorCode, metadata: AppErrorMetadata<ErrorCode>, context?: AppErrorContext) {
		const definition = appErrorCodes[code];
		super(definition.description);
		this.name = definition.name;
		Object.setPrototypeOf(this, AppError.prototype);
		Error.captureStackTrace(this, this.constructor);

		this.code = code;
		this.status = definition.status || httpStatusCodes.INTERNAL_SERVER_ERROR;

		this.metadata = definition.metadata.parse(metadata) as AppErrorMetadata<ErrorCode>;
		this.context = context;
	}
}

export function isAppError(error: unknown): error is AppError<AppErrorCodes> {
	return error instanceof AppError;
}
