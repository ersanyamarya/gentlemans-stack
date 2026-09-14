import type { Log } from "evlog";

export const STATUSES = ["disconnected", "connected", "connecting", "disconnecting", "error", "reconnecting", "unknown"] as const;

export type Status = (typeof STATUSES)[number];

export type HealthCheck = {
	connected: boolean;
	details?: Record<string, unknown>;
	status: Status;
};

export type ConnectorInfo = {
	healthCheck: () => Promise<HealthCheck> | HealthCheck;
	name: string;
};

export type Connector<Connection = unknown> = {
	connect: () => Promise<ConnectorInfo> | ConnectorInfo;
	disconnect: () => Promise<void> | void;
	getConnection: () => Connection;
	getRefreshedConnection?: () => Promise<Connection>;
};

export type ConnectorFactory<ConnectorConfig = Record<string, unknown>, Connection = unknown> = (
	logger: Log,
	config: ConnectorConfig
) => Connector<Connection>;
