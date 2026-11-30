import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { Implementers } from "./implementers";

type AuditHandlersParams = {
	auditRepository: AuditDomainRepository;
	implementers: Implementers;
};

/**
 * The workspace's audit trail for owners and admins (`audit:read`). The row's `ip`, `spanId` and `traceId` stay in the
 * database for operators; the page schema leaves them out, and they are dropped here too rather than relying on it.
 */
export const createAuditHandlers = ({ auditRepository, implementers: { guarded } }: AuditHandlersParams) => ({
	list: guarded.audit.list.handler(async ({ input }) => {
		const page = await auditRepository.list(input);
		return {
			items: page.items.map(({ context: { ip: _ip, spanId: _spanId, traceId: _traceId, ...context }, ...event }) => ({
				...event,
				context,
			})),
			nextCursor: page.nextCursor,
		};
	}),
});
