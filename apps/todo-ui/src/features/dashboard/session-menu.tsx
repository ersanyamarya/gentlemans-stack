import { Button } from "@gentlemans-stack/design-system";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { authClient } from "../../lib/auth-client";
import { m } from "../../paraglide/messages.js";

export const SessionMenu = () => {
	const { data } = authClient.useSession();
	const navigate = useNavigate();
	const handleSignOut = useCallback(async () => {
		await authClient.signOut();
		await navigate({ to: "/" });
	}, [navigate]);

	if (!data) {
		return null;
	}

	return (
		<div className="flex items-center gap-2">
			<span className="text-muted-foreground text-sm">{data.user.name}</span>
			<Button onClick={handleSignOut} size="sm" variant="outline">
				{m.session_sign_out()}
			</Button>
		</div>
	);
};
