import { toast } from "@gentlemans-stack/design-system";
import { m } from "../../paraglide/messages.js";

/** The `cause` an IAM refusal carries (`RESOURCE_CONFLICT`, `USER_UNAUTHORIZED`), when there is one. */
const causeOf = (error: unknown) => (error as { data?: { cause?: unknown } } | null)?.data?.cause;

export const workspaceErrorMessage = (error: unknown) => {
	const cause = causeOf(error);
	if (cause === "last_owner") {
		return m.ws_error_last_owner();
	}
	if (cause === "insufficient_role") {
		return m.ws_error_insufficient_role();
	}
	return m.ws_error();
};

export const showWorkspaceError = (error: unknown) => toast.error(workspaceErrorMessage(error));
