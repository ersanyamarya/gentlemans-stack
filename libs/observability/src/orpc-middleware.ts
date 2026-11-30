import type { Attributes } from "@opentelemetry/api";
import { os } from "@orpc/server";
import { withSpan } from "./lib/with-span";

/** What the middleware reads from the context; both are set by the auth and intent middleware that run before it. */
type TracedContext = {
	membership?: { workspaceId: string };
	principal?: { id: string };
};

/**
 * Wraps a procedure in a span named after its path (`workspaces.create`) and tags it with `user.id` and `workspace.id`.
 * Attach it after the authenticate and intent middleware, so those two are known. oRPC's own spans (`@orpc/otel`, started
 * in `./instrument`) are named after the HTTP route and stay as the parents.
 */
export const createSpanMiddleware = () =>
	os.$context<TracedContext>().middleware(({ context, next, path }) => {
		const attributes: Attributes = {};
		if (context.principal) {
			attributes["user.id"] = context.principal.id;
		}
		if (context.membership) {
			attributes["workspace.id"] = context.membership.workspaceId;
		}
		return withSpan(path.join("."), attributes, () => Promise.resolve(next()));
	});
