import type { AuditAction, AuditEventView } from "@gentlemans-stack/audit-model";
import { auditActionSchema } from "@gentlemans-stack/audit-model";
import { Badge, Button, EmptyState, SelectField } from "@gentlemans-stack/design-system";
import type { ColumnDef } from "@gentlemans-stack/design-system/data-table";
import { DataTable } from "@gentlemans-stack/design-system/data-table";
import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { iamOrpc } from "../../lib/iam-orpc";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";

const ALL = "all";

/** The actions that carry a workspace id and so appear in this feed; the account actions are never in it. */
const WORKSPACE_ACTIONS = [
	"invite.accepted",
	"invite.revoked",
	"member.invited",
	"member.removed",
	"member.role_changed",
	"todo.deleted",
	"workspace.renamed",
] as const satisfies readonly AuditAction[];

const actionLabel = (action: AuditAction): string => {
	const labels: Record<AuditAction, () => string> = {
		account_deleted: m.audit_action_account_deleted,
		account_restored: m.audit_action_account_restored,
		impersonation_started: m.audit_action_impersonation_started,
		impersonation_stopped: m.audit_action_impersonation_stopped,
		"invite.accepted": m.audit_action_invite_accepted,
		"invite.revoked": m.audit_action_invite_revoked,
		"member.invited": m.audit_action_member_invited,
		"member.removed": m.audit_action_member_removed,
		"member.role_changed": m.audit_action_member_role_changed,
		passkey_added: m.audit_action_passkey_added,
		password_changed: m.audit_action_password_changed,
		session_revoked: m.audit_action_session_revoked,
		signed_in: m.audit_action_signed_in,
		"todo.deleted": m.audit_action_todo_deleted,
		two_factor_enabled: m.audit_action_two_factor_enabled,
		"workspace.renamed": m.audit_action_workspace_renamed,
	};
	return labels[action]();
};

const outcomeLabel = (outcome: AuditEventView["outcome"]): string => {
	const labels: Record<AuditEventView["outcome"], () => string> = {
		denied: m.audit_outcome_denied,
		failed: m.audit_outcome_failed,
		success: m.audit_outcome_success,
	};
	return labels[outcome]();
};

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
	["day", 86_400_000],
	["hour", 3_600_000],
	["minute", 60_000],
];

/** "5 minutes ago" in the active locale; under a minute reads "now". */
export const relativeTime = (iso: string, now: number = Date.now()): string => {
	const elapsed = new Date(iso).getTime() - now;
	const formatter = new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto" });
	for (const [unit, size] of RELATIVE_UNITS) {
		if (Math.abs(elapsed) >= size) {
			return formatter.format(Math.round(elapsed / size), unit);
		}
	}
	return formatter.format(0, "second");
};

const OUTCOME_VARIANT = { denied: "destructive", failed: "destructive", success: "secondary" } as const;

const columns: ColumnDef<AuditEventView>[] = [
	{
		accessorFn: (event) => event.at,
		cell: ({ row }) => (
			<time
				className="text-muted-foreground"
				dateTime={row.original.at}
				title={new Date(row.original.at).toLocaleString(getLocale())}
			>
				{relativeTime(row.original.at)}
			</time>
		),
		enableSorting: false,
		header: () => m.ws_col_when(),
		id: "when",
	},
	{
		accessorFn: (event) => event.actor.name ?? event.actor.email ?? m.ws_activity_system(),
		cell: ({ row }) => (
			<span className="font-medium">{row.original.actor.name ?? row.original.actor.email ?? m.ws_activity_system()}</span>
		),
		enableSorting: false,
		header: () => m.ws_col_actor(),
		id: "actor",
	},
	{
		accessorFn: (event) => actionLabel(event.action),
		enableSorting: false,
		header: () => m.ws_col_action(),
		id: "action",
	},
	{
		accessorFn: (event) => event.target?.label ?? "",
		cell: ({ row }) => <span className="text-muted-foreground">{row.original.target?.label ?? ""}</span>,
		enableSorting: false,
		header: () => m.ws_col_target(),
		id: "target",
	},
	{
		accessorFn: (event) => outcomeLabel(event.outcome),
		cell: ({ row }) => <Badge variant={OUTCOME_VARIANT[row.original.outcome]}>{outcomeLabel(row.original.outcome)}</Badge>,
		enableSorting: false,
		header: () => m.ws_col_outcome(),
		id: "outcome",
	},
];

const getEventId = (event: AuditEventView) => event.id;

/** The workspace's audit trail, newest first, filtered on the server by action and person. Owners and admins only (`audit:read`). */
export const ActivityTab = ({ workspace }: { workspace: Workspace }) => {
	const [action, setAction] = useState<string>(ALL);
	const [actorId, setActorId] = useState<string>(ALL);
	const members = useQuery(iamOrpc.members.list.queryOptions({ input: { workspaceId: workspace.id } }));
	const activity = useInfiniteQuery(
		iamOrpc.audit.list.infiniteOptions({
			getNextPageParam: (page) => page.nextCursor,
			initialPageParam: undefined as string | undefined,
			input: (cursor: string | undefined) => ({
				action: action === ALL ? undefined : auditActionSchema.parse(action),
				actorId: actorId === ALL ? undefined : actorId,
				cursor,
				workspaceId: workspace.id,
			}),
		})
	);
	const actionOptions = useMemo(
		() => [
			{ label: m.ws_activity_action_all(), value: ALL },
			...WORKSPACE_ACTIONS.map((value) => ({ label: actionLabel(value), value })),
		],
		[]
	);
	const actorOptions = useMemo(
		() => [
			{ label: m.ws_activity_actor_all(), value: ALL },
			...(members.data ?? []).map((member) => ({ label: member.name || member.email, value: member.userId })),
		],
		[members.data]
	);
	// biome-ignore lint/suspicious/noUnnecessaryConditions: Biome cannot resolve this TanStack Query result type; tsc types `data` as possibly undefined, which it is until the first page loads
	const events = useMemo(() => activity.data?.pages.flatMap((page) => page.items) ?? [], [activity.data]);
	const handleMore = useCallback(() => activity.fetchNextPage(), [activity]);

	return (
		<div className="flex flex-col gap-4">
			<p className="text-muted-foreground text-sm">{m.ws_activity_note()}</p>
			<div className="flex flex-wrap items-center gap-2">
				<div className="w-56">
					<SelectField
						hideLabel
						label={m.ws_activity_filter_action()}
						onChange={setAction}
						options={actionOptions}
						value={action}
					/>
				</div>
				<div className="w-56">
					<SelectField
						hideLabel
						label={m.ws_activity_filter_actor()}
						onChange={setActorId}
						options={actorOptions}
						value={actorId}
					/>
				</div>
			</div>
			{activity.isError ? <p className="text-destructive text-sm">{m.ws_activity_error()}</p> : null}
			<DataTable columns={columns} data={events} emptyState={<EmptyState title={m.ws_activity_empty()} />} getRowId={getEventId} />
			{activity.hasNextPage ? (
				<div className="flex justify-center">
					<Button disabled={activity.isFetchingNextPage} onClick={handleMore} variant="outline">
						{m.ws_activity_more()}
					</Button>
				</div>
			) : null}
		</div>
	);
};
