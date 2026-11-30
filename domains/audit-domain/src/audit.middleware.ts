import { randomUUID } from "node:crypto";
import { isAppError } from "@gentlemans-stack/app-errors";
import type {
	AuditActor,
	AuditChanges,
	AuditEvent,
	AuditEventInput,
	AuditProcedureMeta,
	AuditTarget,
} from "@gentlemans-stack/audit-model";
import { getTraceContext } from "@gentlemans-stack/observability";
import { os } from "@orpc/server";
import type { ClientSession } from "mongoose";
import type { AuditDomainRepository } from "./audit.repository";

const FORWARDED_FOR_HEADER = "x-forwarded-for";
const REQUEST_ID_HEADER = "x-request-id";
const USER_AGENT_HEADER = "user-agent";
const MAX_USER_AGENT_LENGTH = 200;
const DENIED_STATUSES = new Set([401, 403]);
/** Cloud Run's front end appends one address to x-forwarded-for; entries left of it come from the caller and can be forged. */
const TRUSTED_PROXY_HOPS = 1;

/** The request fields the middleware reads. Generic so a service's full `RequestContext` and a test double both fit. */
export type AuditMiddlewareContext = {
	headers: Record<string, string | undefined>;
	logger: {
		// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant, so a richer logger still fits
		error(message: string, meta?: Record<string, unknown>): void;
	};
	principal?: { claims?: unknown; id: string };
};

/** What a handler passes to `context.audit.record`. The action, actor and request context come from the middleware. */
export type AuditRecordOptions = {
	changes?: AuditChanges;
	/** The caller's transaction session: the row then commits or aborts with the change it describes. */
	session?: ClientSession;
	target?: AuditTarget;
	/** For a procedure whose input has no `workspaceId` (accepting an invite). */
	workspaceId?: string;
};

/**
 * Added to the context of an audited procedure. Calling `record` makes the row explicit: the middleware then skips its own
 * success row for this call. A failure still gets its own `denied` or `failed` row.
 */
export type AuditRecorder = {
	// biome-ignore lint/style/useConsistentMethodSignatures: method signatures keep the parameters bivariant
	record(options?: AuditRecordOptions): Promise<AuditEvent>;
};

export type CreateAuditMiddlewareDeps = {
	auditRepository: Pick<AuditDomainRepository, "record">;
	service: string;
};

const claimsOf = (principal: AuditMiddlewareContext["principal"]): { email?: string; name?: string } => {
	const claims = principal?.claims;
	return typeof claims === "object" && claims !== null ? (claims as { email?: string; name?: string }) : {};
};

const toActor = (principal: AuditMiddlewareContext["principal"]): AuditActor => {
	if (!principal) {
		return { type: "system" };
	}
	const { email, name } = claimsOf(principal);
	return { ...(email ? { email } : {}), id: principal.id, ...(name ? { name } : {}), type: "user" };
};

/** The caller's address as the trusted proxy saw it; `undefined` when no proxy header is present. */
export const resolveAuditClientIp = (headers: AuditMiddlewareContext["headers"]): string | undefined => {
	const hops = (headers[FORWARDED_FOR_HEADER] ?? "")
		.split(",")
		.map((hop) => hop.trim())
		.filter((hop) => hop !== "");
	return hops.at(-TRUSTED_PROXY_HOPS);
};

const readWorkspaceId = (input: unknown): string | undefined => {
	const workspaceId = typeof input === "object" && input !== null ? (input as { workspaceId?: unknown }).workspaceId : undefined;
	return typeof workspaceId === "string" && workspaceId !== "" ? workspaceId : undefined;
};

const toFailureOutcome = (error: unknown): "denied" | "failed" =>
	isAppError(error) && DENIED_STATUSES.has(error.status) ? "denied" : "failed";

type EventDraft = AuditRecordOptions & { action: AuditEventInput["action"]; outcome: AuditEventInput["outcome"] };

/** Builds the row for one request: who acted, where it came from, and the trace it belongs to. */
const buildAuditEvent = (
	{ headers, principal }: AuditMiddlewareContext,
	{ input, requestId, service }: { input: unknown; requestId: string; service: string },
	draft: EventDraft
): AuditEventInput => {
	const trace = getTraceContext();
	const ip = resolveAuditClientIp(headers);
	const userAgent = headers[USER_AGENT_HEADER]?.slice(0, MAX_USER_AGENT_LENGTH);
	const workspaceId = draft.workspaceId ?? readWorkspaceId(input);
	return {
		action: draft.action,
		actor: toActor(principal),
		...(draft.changes ? { changes: draft.changes } : {}),
		context: {
			...(ip ? { ip } : {}),
			requestId,
			service,
			...(trace ?? {}),
			...(userAgent ? { userAgent } : {}),
		},
		outcome: draft.outcome,
		...(draft.target ? { target: draft.target } : {}),
		...(workspaceId ? { workspaceId } : {}),
	};
};

/** What the contract's extractors say about this call; empty when it declares none. */
const extractDetails = (
	meta: AuditProcedureMeta,
	input: unknown,
	output: unknown
): Pick<AuditRecordOptions, "changes" | "target"> => {
	const changes = meta.changes?.({ input, output });
	const target = meta.target?.({ input, output });
	return { ...(changes ? { changes } : {}), ...(target ? { target } : {}) };
};

// A handler that records without declaring `.meta({ audit })` is a wiring mistake: fail loudly.
const unauditedRecorder: AuditRecorder = {
	record: () => Promise.reject(new Error("This procedure declares no audit meta, so it cannot record an audit event.")),
};

/**
 * Records an audit row for every procedure that declares `.meta({ audit })`. Attach it after the authenticate middleware and
 * before the intent guard, so a denied attempt is recorded too. A failed audit write is logged and never fails the request.
 */
export const createAuditMiddleware = <TContext extends AuditMiddlewareContext>({
	auditRepository,
	service,
}: CreateAuditMiddlewareDeps) =>
	os
		.$context<TContext>()
		.$meta<{ audit?: AuditProcedureMeta }>({})
		.middleware(async ({ context, next, procedure }, input) => {
			// A router that wraps already-guarded procedures can run this middleware twice. The outer run owns the recorder and the
			// success row; an inner run passes through, so the handler's `record` and the row's flag are the same object.
			const owned = (context as { audit?: AuditRecorder }).audit;
			if (owned) {
				return next({ context: { ...context, audit: owned } });
			}
			const meta = procedure["~orpc"].meta.audit;
			const request = { input, requestId: context.headers[REQUEST_ID_HEADER] ?? randomUUID(), service };
			/** Best effort: the audit row must never turn a finished request into an error. */
			const recordQuietly = async (draft: EventDraft) => {
				try {
					await auditRepository.record(buildAuditEvent(context, request, draft));
				} catch (error) {
					context.logger.error("Audit write failed", {
						action: draft.action,
						error: error instanceof Error ? error.message : String(error),
					});
				}
			};

			let recorded = false;
			const audit: AuditRecorder = meta
				? {
						record: async (options = {}) => {
							const event = await auditRepository.record(
								buildAuditEvent(context, request, { ...options, action: meta.action, outcome: "success" }),
								{ session: options.session }
							);
							recorded = true;
							return event;
						},
					}
				: unauditedRecorder;

			const run = () => next({ context: { ...context, audit } });
			let result: Awaited<ReturnType<typeof run>>;
			try {
				result = await run();
			} catch (error) {
				if (meta) {
					await recordQuietly({ ...extractDetails(meta, input, undefined), action: meta.action, outcome: toFailureOutcome(error) });
				}
				throw error;
			}
			if (meta && !recorded) {
				await recordQuietly({ ...extractDetails(meta, input, result.output), action: meta.action, outcome: "success" });
			}
			return result;
		});
