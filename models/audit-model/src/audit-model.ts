import { z } from "zod";

export const auditEventIdSchema = z
	.string()
	.regex(/^[0-9a-fA-F]{24}$/u)
	.meta({ id: "AuditEventId" });

/** Everything the audit log records. New actions are added here and, if they carry changes, in `AUDIT_CHANGE_FIELDS`. */
export const AUDIT_ACTIONS = [
	"account_deleted",
	"account_restored",
	"impersonation_started",
	"impersonation_stopped",
	"invite.accepted",
	"invite.revoked",
	"member.invited",
	"member.removed",
	"member.role_changed",
	"passkey_added",
	"password_changed",
	"session_revoked",
	"signed_in",
	"todo.deleted",
	"two_factor_enabled",
	"workspace.renamed",
] as const;

export const auditActionSchema = z.enum(AUDIT_ACTIONS).meta({ id: "AuditAction" });

export const AUDIT_OUTCOMES = ["denied", "failed", "success"] as const;

export const auditOutcomeSchema = z.enum(AUDIT_OUTCOMES).meta({ id: "AuditOutcome" });

/** A snapshot of who acted, so the row stays readable after the user is renamed or deleted. */
export const auditActorSchema = z
	.object({
		email: z.string().optional(),
		id: z.string().min(1).optional(),
		name: z.string().optional(),
		type: z.enum(["system", "user"]),
	})
	.meta({ id: "AuditActor" });

export const auditTargetSchema = z
	.object({
		id: z.string().min(1),
		label: z.string().optional(),
		type: z.string().min(1),
	})
	.meta({ id: "AuditTarget" });

const auditChangeValuesSchema = z.record(z.string(), z.json());

export const auditChangesSchema = z
	.object({
		after: auditChangeValuesSchema.optional(),
		before: auditChangeValuesSchema.optional(),
	})
	.meta({ id: "AuditChanges" });

export const auditContextSchema = z
	.object({
		ip: z.string().optional(),
		requestId: z.string().min(1),
		service: z.string().min(1),
		spanId: z.string().optional(),
		traceId: z.string().optional(),
		userAgent: z.string().optional(),
	})
	.meta({ id: "AuditContext" });

/** What a caller passes to `record`: the repository assigns `id` and `at`. */
export const auditEventInputSchema = z
	.object({
		action: auditActionSchema,
		actor: auditActorSchema,
		changes: auditChangesSchema.optional(),
		context: auditContextSchema,
		outcome: auditOutcomeSchema,
		target: auditTargetSchema.optional(),
		workspaceId: z
			.string()
			.regex(/^[0-9a-fA-F]{24}$/u)
			.optional(),
	})
	.meta({ id: "AuditEventInput" });

export const auditEventSchema = auditEventInputSchema
	.extend({
		at: z.iso.datetime(),
		id: auditEventIdSchema,
	})
	.meta({ id: "AuditEvent" });

/** What a workspace admin may read: the request context minus what only an operator needs (`ip`, `spanId`, `traceId`). */
export const auditEventViewSchema = auditEventSchema
	.extend({ context: auditContextSchema.omit({ ip: true, spanId: true, traceId: true }) })
	.meta({ id: "AuditEventView" });

export const AUDIT_LIST_MAX_LIMIT = 100;
export const AUDIT_LIST_DEFAULT_LIMIT = 50;

export const auditListQuerySchema = z
	.object({
		action: auditActionSchema.optional(),
		actorId: z.string().min(1).optional(),
		cursor: z.string().min(1).optional(),
		limit: z.number().int().min(1).max(AUDIT_LIST_MAX_LIMIT).default(AUDIT_LIST_DEFAULT_LIMIT),
		workspaceId: z.string().regex(/^[0-9a-fA-F]{24}$/u),
	})
	.meta({ id: "AuditListQuery" });

export const auditPageViewSchema = z
	.object({
		items: z.array(auditEventViewSchema),
		nextCursor: z.string().optional(),
	})
	.meta({ id: "AuditPageView" });

export const auditPageSchema = z
	.object({
		items: z.array(auditEventSchema),
		nextCursor: z.string().optional(),
	})
	.meta({ id: "AuditPage" });

/**
 * The only fields an action may keep in `changes.before` / `changes.after`. Anything else is dropped before a row is written,
 * so a caller can never leak a token, an email body or a password hash into the log by passing a whole object.
 */
export const AUDIT_CHANGE_FIELDS = {
	account_deleted: [],
	account_restored: [],
	impersonation_started: [],
	impersonation_stopped: [],
	"invite.accepted": ["role"],
	"invite.revoked": ["role"],
	"member.invited": ["role"],
	"member.removed": ["role"],
	"member.role_changed": ["role"],
	passkey_added: [],
	password_changed: [],
	session_revoked: [],
	signed_in: [],
	"todo.deleted": ["title"],
	two_factor_enabled: [],
	"workspace.renamed": ["name"],
} as const satisfies Record<AuditAction, readonly string[]>;

/** Keeps only the allow-listed fields of `changes` for `action`; `undefined` when nothing is left. */
export const pickAllowedChanges = (action: AuditAction, changes: AuditChanges | undefined): AuditChanges | undefined => {
	if (!changes) {
		return undefined;
	}
	const allowed: readonly string[] = AUDIT_CHANGE_FIELDS[action];
	const pick = (values: AuditChanges["before"]) => {
		const kept = Object.entries(values ?? {}).filter(([field]) => allowed.includes(field));
		return kept.length > 0 ? Object.fromEntries(kept) : undefined;
	};
	const before = pick(changes.before);
	const after = pick(changes.after);
	return before || after ? { ...(after ? { after } : {}), ...(before ? { before } : {}) } : undefined;
};

/**
 * What a contract procedure declares in its `.meta({ audit })`: the action, and optional extractors for the target and the
 * changes. They run for the audit middleware with the procedure's input and, after a success, its output (`undefined` when the
 * procedure failed or was denied), so they must cope with a missing output. `any` is deliberate: oRPC's `.meta()` merge drops
 * method bivariance, and a contract needs to type `input` and `output` precisely.
 */
// biome-ignore lint/suspicious/noExplicitAny: lets each contract type the extractor's input and output exactly
type AuditExtractorParams = { input: any; output: any };

export type AuditProcedureMeta = {
	readonly action: AuditAction;
	readonly changes?: (params: AuditExtractorParams) => AuditChanges | undefined;
	readonly target?: (params: AuditExtractorParams) => AuditTarget | undefined;
};

export type AuditAction = z.infer<typeof auditActionSchema>;
export type AuditActor = z.infer<typeof auditActorSchema>;
export type AuditChanges = z.infer<typeof auditChangesSchema>;
export type AuditContext = z.infer<typeof auditContextSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type AuditEventView = z.infer<typeof auditEventViewSchema>;
export type AuditEventInput = z.infer<typeof auditEventInputSchema>;
export type AuditListQuery = z.input<typeof auditListQuerySchema>;
export type AuditOutcome = z.infer<typeof auditOutcomeSchema>;
export type AuditPage = z.infer<typeof auditPageSchema>;
export type AuditTarget = z.infer<typeof auditTargetSchema>;
