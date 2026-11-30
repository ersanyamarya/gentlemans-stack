import { metrics } from "@opentelemetry/api";

const METER_NAME = "@gentlemans-stack/observability";

/**
 * The named instruments the stack records. Add one here rather than creating ad-hoc meters in a handler. Request duration
 * is not here: `instrumentation-http` already records it for every service.
 */
export const createMetrics = () => {
	const meter = metrics.getMeter(METER_NAME);
	return {
		authFailures: meter.createCounter("auth.failures", { description: "Rejected sign-ins and authorization failures." }),
		invitesAccepted: meter.createCounter("workspace.invites.accepted", { description: "Workspace invitations accepted." }),
	};
};
