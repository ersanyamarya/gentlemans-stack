export const UNKNOWN_SERVICE = "unknown-service";

export type ObservabilityConfig = {
	deployEnv: string;
	enabled: boolean;
	otlpEndpoint: string;
	serviceName: string;
	serviceVersion: string;
};

/** Reads the standard `OTEL_*` variables plus `DEPLOY_ENV` and `SERVICE_VERSION`. `OTEL_SDK_DISABLED=true` turns everything off.
 * The variable beats the in-code `defaults.serviceName` that each service passes. */
export const loadObservabilityConfig = (
	env: NodeJS.ProcessEnv = process.env,
	defaults: { serviceName?: string } = {}
): ObservabilityConfig => ({
	deployEnv: env.DEPLOY_ENV ?? "local",
	enabled: env.OTEL_SDK_DISABLED !== "true",
	otlpEndpoint: env.OTEL_EXPORTER_OTLP_ENDPOINT ?? "http://localhost:4318",
	serviceName: env.OTEL_SERVICE_NAME ?? defaults.serviceName ?? UNKNOWN_SERVICE,
	serviceVersion: env.SERVICE_VERSION ?? "0.0.0",
});
