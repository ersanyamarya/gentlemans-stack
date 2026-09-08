import type { ServerType } from "@hono/node-server";
import type { Log as Logger } from "evlog";

export const gracefulShutdown = (server: ServerType, logger: Logger, onShutdown?: () => Promise<void> | void) => {
	// graceful shutdown
	process.on("SIGINT", () => {
		server.close();
		if (onShutdown) {
			onShutdown();
		}
		logger.info({
			action: "gracefulShutdown",
			message: "Shutting down the server gracefully...",
			reason: "receivedSIGINT",
		});
		process.exit(0);
	});
	process.on("SIGTERM", () => {
		server.close((err) => {
			if (err) {
				logger.error({
					action: "gracefulShutdown",
					error: err instanceof Error ? { message: err.message, name: err.name, stack: err.stack } : err,
					message: "Failed to close the server cleanly",
					reason: "serverCloseError",
				});
				process.exit(1);
			}
			if (onShutdown) {
				onShutdown();
			}
			logger.info({
				action: "gracefulShutdown",
				message: "Shutting down the server gracefully...",
				reason: "receivedSIGTERM",
			});
			process.exit(0);
		});
	});
};
