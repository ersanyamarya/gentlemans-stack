import { Button, toast } from "@gentlemans-stack/design-system";
import { useMutation } from "@tanstack/react-query";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { m } from "../../paraglide/messages.js";
import { localizeHref } from "../../paraglide/runtime.js";

/** Shown while an admin is acting as another user (the session's `impersonatedBy` is set). */
export const ImpersonationBanner = () => {
	const { data } = authClient.useSession();
	const stop = useMutation({
		mutationFn: () => unwrap(authClient.admin.stopImpersonating()),
		onError: () => toast.error(m.admin_action_error()),
		onSuccess: () => window.location.assign(localizeHref("/dashboard/admin")),
	});
	const handleStop = useCallback(() => stop.mutate(), [stop]);

	if (!data?.session?.impersonatedBy) {
		return null;
	}

	return (
		<div className="flex items-center justify-between gap-4 bg-warning px-4 py-2 text-sm text-warning-foreground" role="status">
			<span>{m.impersonation_banner({ name: data.user.name })}</span>
			<Button disabled={stop.isPending} onClick={handleStop} size="sm" variant="outline">
				{m.impersonation_stop()}
			</Button>
		</div>
	);
};
