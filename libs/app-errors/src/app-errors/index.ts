import type { AppErrorCode, AppErrorMetadata as PublicAppErrorMetadata } from "@gentlemans-stack/app-error-model";
import { appErrorDefinitions } from "@gentlemans-stack/app-error-model";

export type AppErrorCodes = AppErrorCode;

export type AppErrorContext = Record<string, unknown>;

export type AppErrorMetadata<ErrorCode extends AppErrorCode> = PublicAppErrorMetadata<ErrorCode>;

export class AppError<ErrorCode extends AppErrorCode> extends Error {
	readonly code: ErrorCode;
	readonly status: number;
	readonly context?: AppErrorContext;
	readonly metadata: AppErrorMetadata<ErrorCode>;

	constructor(code: ErrorCode, metadata: AppErrorMetadata<ErrorCode>, context?: AppErrorContext) {
		const definition = appErrorDefinitions[code];
		super(definition.description);
		this.name = definition.name;
		Object.setPrototypeOf(this, AppError.prototype);
		Error.captureStackTrace(this, this.constructor);

		this.code = code;
		this.status = definition.status;

		this.metadata = definition.metadata.parse(metadata) as AppErrorMetadata<ErrorCode>;
		this.context = context;
	}
}

export const isAppError = (error: unknown): error is AppError<AppErrorCode> => error instanceof AppError;
