import type { ServerType } from "@hono/node-server";
import type { Log as Logger } from "evlog";

/** Cloud Run and Docker kill the process about 10 seconds after SIGTERM, so give up before they do. */
const SHUTDOWN_TIMEOUT_MS = 8000;

const describeError = (error: unknown) =>
	error instanceof Error ? { message: error.message, name: error.name, stack: error.stack } : error;

export const gracefulShutdown = (server: ServerType, logger: Logger, onShutdown?: () => Promise<void> | void) => {
	let shuttingDown = false;

	const closeServer = () =>
		new Promise<void>((resolve, reject) => {
			server.close((error) => (error ? reject(error) : resolve()));
		});

	const shutdown = async (reason: string, waitForRequests: boolean) => {
		if (shuttingDown) {
			return;
		}
		shuttingDown = true;
		logger.info({ action: "gracefulShutdown", message: "Shutting down the server gracefully...", reason });

		const deadline = setTimeout(() => {
			logger.error({ action: "gracefulShutdown", message: "Shutdown timed out", reason: "shutdownTimeout" });
			process.exit(1);
		}, SHUTDOWN_TIMEOUT_MS);

		try {
			// SIGINT is a developer pressing Ctrl+C: stop accepting connections, but don't wait for the open ones.
			const closed = closeServer();
			if (waitForRequests) {
				await closed;
			} else {
				closed.catch((error: unknown) => {
					logger.warn({ action: "gracefulShutdown", error: describeError(error), message: "Server was not running" });
				});
			}
			await onShutdown?.();
		} catch (error) {
			logger.error({
				action: "gracefulShutdown",
				error: describeError(error),
				message: "Failed to shut down cleanly",
				reason: "shutdownError",
			});
			process.exit(1);
		} finally {
			clearTimeout(deadline);
		}
		process.exit(0);
	};

	process.on("SIGINT", () => shutdown("receivedSIGINT", false));
	process.on("SIGTERM", () => shutdown("receivedSIGTERM", true));
};
