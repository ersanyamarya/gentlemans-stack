import type { Log as Logger } from "evlog";
import { createError } from "evlog";

/**
 * Handles unhandled promise rejections by throwing the reason.
 * @param reason - The reason for the unhandled rejection.
 */
export const handleUnhandledRejection = (reason: unknown): never => {
	throw createError({
		cause: reason instanceof Error ? reason : undefined,
		fix: "Attach a rejection handler or wrap the async work in a try/catch block",
		internal: { reason: reason instanceof Error ? reason.message : String(reason) },
		message: "Unhandled promise rejection",
		status: 500,
		why: "A promise rejected without a catch handler",
	});
};

/**
 * Handles uncaught exceptions by logging the error message.
 * @param logger - Logger instance for error logging.
 * @param error - The uncaught error.
 */
export const handleUncaughtException = (logger: Logger, error: Error): void => {
	logger.error({
		action: "uncaughtException",
		errorMessage: error.message,
		errorName: error.name,
		message: "Unhandled exception",
		stack: error.stack,
	});
};

/**
 * Sets up event listeners for unhandled rejections and uncaught exceptions.
 * @param logger - Logger instance for error logging.
 * @param proc - NodeJS.Process object (default: global process).
 */
export const exceptions = (logger: Logger, proc: NodeJS.Process = process): void => {
	proc.on("unhandledRejection", handleUnhandledRejection);
	proc.on("uncaughtException", (error: Error) => handleUncaughtException(logger, error));
};
