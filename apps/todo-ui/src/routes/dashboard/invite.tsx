import { ActionButton, Button } from "@gentlemans-stack/design-system";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { PageHeader } from "../../features/dashboard/page-header";
import { useActiveWorkspace } from "../../features/workspaces/active-workspace";
import { authClient } from "../../lib/auth-client";
import { iamOrpc } from "../../lib/iam-orpc";
import { useHashToken } from "../../lib/use-hash-token";
import { m } from "../../paraglide/messages.js";

type Refusal = "already_member" | "email_mismatch" | "email_unverified" | "invalid" | "missing" | "other";

const causeOf = (error: unknown): Refusal => {
	const data = (error as { data?: { cause?: string } } | null)?.data;
	if (data?.cause === "email_mismatch" || data?.cause === "already_member" || data?.cause === "email_unverified") {
		return data.cause;
	}
	const code = (error as { code?: string } | null)?.code;
	return data?.cause === "invite_expired" || data?.cause === "invite_used" || code === "NOT_FOUND" ? "invalid" : "other";
};

const RefusalCard = ({ refusal }: { refusal: Refusal }) => {
	const navigate = useNavigate();
	const handleSignOut = useCallback(async () => {
		await authClient.signOut();
		await navigate({ to: "/" });
	}, [navigate]);
	const copy = {
		already_member: [m.invite_already_member_title(), m.invite_already_member_description()],
		email_mismatch: [m.invite_mismatch_title(), m.invite_mismatch_description()],
		email_unverified: [m.invite_unverified_title(), m.invite_unverified_description()],
		invalid: [m.invite_invalid_title(), m.invite_invalid_description()],
		missing: [m.invite_missing_title(), m.invite_missing_description()],
		other: [m.ws_error(), ""],
	}[refusal];

	return (
		<section className="flex flex-col gap-4 rounded-lg border p-6">
			<PageHeader description={copy[1]} title={copy[0]} />
			{refusal === "email_mismatch" ? (
				<ActionButton onAction={handleSignOut} variant="outline">
					{m.session_sign_out()}
				</ActionButton>
			) : (
				<Button asChild variant="outline">
					<Link to="/dashboard/todos">{m.invite_go_dashboard()}</Link>
				</Button>
			)}
		</section>
	);
};

const AcceptInvite = () => {
	// In the fragment, which only the browser has: a server render shows nothing yet.
	const token = useHashToken();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { setActiveId } = useActiveWorkspace();
	const accept = useMutation(
		iamOrpc.invitations.accept.mutationOptions({
			onSuccess: async (workspace) => {
				await queryClient.invalidateQueries({ queryKey: iamOrpc.key() });
				setActiveId(workspace.id);
				await navigate({ to: "/dashboard/todos" });
			},
		})
	);
	const handleJoin = useCallback(async () => (token ? await accept.mutateAsync({ token }) : undefined), [accept, token]);

	if (token === undefined) {
		return null;
	}
	if (token === null) {
		return <RefusalCard refusal="missing" />;
	}
	if (accept.isError) {
		return <RefusalCard refusal={causeOf(accept.error)} />;
	}

	return (
		<section className="flex flex-col gap-4 rounded-lg border p-6">
			<PageHeader description={m.invite_ready_description()} title={m.invite_ready_title()} />
			<ActionButton onAction={handleJoin}>{m.invite_join()}</ActionButton>
		</section>
	);
};

// The dashboard guard sends a signed-out visitor to login and back here, so only a signed-in user reaches this page.
export const Route = createFileRoute("/dashboard/invite")({
	component: AcceptInvite,
	staticData: { title: () => m.invite_ready_title() },
});
