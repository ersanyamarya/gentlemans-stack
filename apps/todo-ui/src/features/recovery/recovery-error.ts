import { m } from "../../paraglide/messages.js";

const HTTP_TOO_MANY_REQUESTS = 429;

/** What to tell someone when a recovery call failed for a reason other than the link. */
export const recoveryErrorMessage = (error: unknown): string =>
	(error as { status?: number } | null)?.status === HTTP_TOO_MANY_REQUESTS
		? m.recovery_rate_limited()
		: m.recovery_request_failed();
