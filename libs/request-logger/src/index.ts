import type { AuditableLogger } from "evlog";

type RequestLoggerContext = Record<string, unknown>;

export const getRequestLogger = (logger: AuditableLogger) => {
	const steps: Set<string> = new Set();
	const user: { userId?: string; name?: string } = {};
	const requestLogger = {
		...logger,
		appendStep: (step: string) => {
			steps.add(step);
			logger.set({
				steps: Array.from(steps).join(" ⏭︎  "),
			});
		},
		setContext: (context: RequestLoggerContext) => {
			logger.set(context);
		},
		setUser: (userId: string, userName?: string) => {
			user.userId = userId;
			user.name = userName;
			logger.set({ user });
		},
	};

	return requestLogger;
};

export type RequestLogger = ReturnType<typeof getRequestLogger>;
