const ID_SEGMENT = /^(?:\d+|[0-9a-f]{8}-[0-9a-f-]{27}|[\w-]{20,})$/iu;
const COLLECTOR_PATH = /^\/v1\/(?:logs|metrics|traces)\/?$/u;

/** `/workspaces/65f0…/members/abc` becomes `/workspaces/:id/members/:id`, so a span name never carries an identifier. */
export const normalizeRoute = (url: string | undefined): string => {
	const path = (url ?? "/").split("?")[0] ?? "/";
	return path
		.split("/")
		.map((segment) => (ID_SEGMENT.test(segment) ? ":id" : segment))
		.join("/");
};

/** The name of an incoming server span: the method and the route with identifiers masked (`PATCH /workspaces/:id`). */
export const serverSpanName = ({ method, url }: { method: string | undefined; url: string | undefined }): string =>
	`${method ?? "GET"} ${normalizeRoute(url)}`;

type ServerSpan = { setAttribute: (key: string, value: string) => unknown; updateName: (name: string) => unknown };

/**
 * Names an incoming server span and hides its query string: an email verification request carries its token there, and not
 * every backend sits behind a Collector that strips it.
 */
export const describeServerSpan = (span: ServerSpan, { method, url }: { method: string | undefined; url: string }): void => {
	span.updateName(serverSpanName({ method, url }));
	if (url.includes("?")) {
		span.setAttribute("url.query", "[redacted]");
	}
};

/** CORS preflights and the health probe at `/` say nothing about the app and drown the traces that do. */
export const isNoiseRequest = ({ method, url }: { method: string | undefined; url: string | undefined }): boolean =>
	method === "OPTIONS" || (method === "GET" && normalizeRoute(url) === "/");

/** An outgoing request to the OTLP Collector: tracing the exporter's own traffic creates spans about spans. */
export const isCollectorRequest = ({ path }: { path: string | null | undefined }): boolean =>
	COLLECTOR_PATH.test((path ?? "").split("?")[0] ?? "");
