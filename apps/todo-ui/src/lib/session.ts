import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

const IAM_SERVICE_URL = process.env.IAM_SERVICE_URL ?? "http://localhost:3001";
const SESSION_TIMEOUT_MS = 3000;

export type SessionUser = { email: string; id: string; name: string };

/**
 * Asks iam-service whether the request's cookie holds a live session. Runs on the server (also for client-side
 * navigations, which call it over HTTP), forwards only the `Cookie` header and never logs it. An IAM error, a timeout
 * or a missing cookie all mean "signed out". This is a UX guard: IAM still checks the session on every real request.
 */
export const getSession = createServerFn({ method: "GET" }).handler(async (): Promise<{ user: SessionUser } | null> => {
	const cookie = getRequestHeader("cookie");
	if (!cookie) {
		return null;
	}
	try {
		const response = await fetch(`${IAM_SERVICE_URL}/api/auth/get-session`, {
			headers: { cookie },
			signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
		});
		if (!response.ok) {
			return null;
		}
		const body = (await response.json()) as { user?: SessionUser } | null;
		return body?.user ? { user: { email: body.user.email, id: body.user.id, name: body.user.name } } : null;
	} catch {
		return null;
	}
});
