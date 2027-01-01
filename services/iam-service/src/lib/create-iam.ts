import { createAuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createMongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";
import { createRunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import {
	createAccountDeletionDomainRepository,
	createInvitationDomainRepository,
	createWorkspaceDomainRepository,
} from "@gentlemans-stack/workspace-domain";
import type { log } from "evlog";
import type { Connection } from "mongoose";
import { createAccountDeletion } from "./account-deletion";
import { createIamAuth } from "./auth";
import type { loadIamServiceConfig } from "./config";
import type { AccountContext, SignInAccounts, SignInMethod } from "./sign-in/types";

type CreateIamParams = {
	config: Pick<ReturnType<typeof loadIamServiceConfig>, "auth"> & { signIn: { accountRestoreDays: number } };
	connection: Connection;
	logger: typeof log;
	signIn: SignInMethod & { accounts: SignInAccounts };
};

/** The parts the service and the purge job share: the repositories, Better Auth and account deletion, which need each other. */
export const createIam = ({ config, connection, logger, signIn }: CreateIamParams) => {
	const client = connection.getClient();
	const domains = {
		accountDeletion: createAccountDeletionDomainRepository(connection, logger),
		audit: createAuditDomainRepository(connection, logger),
		invitation: createInvitationDomainRepository(connection, logger),
		workspace: createWorkspaceDomainRepository(connection, logger),
	};
	const idempotencyStore = createMongoIdempotencyStore(connection);
	const runInTransaction = createRunInTransaction(connection);
	const accountDeletion = createAccountDeletion({
		accounts: signIn.accounts,
		// Its type carries every option of this instance, and the linked accounts look the same in all of them.
		authContext: async () => (await auth.$context) as unknown as AccountContext,
		domains,
		idempotencyStore,
		logger,
		restoreDays: config.signIn.accountRestoreDays,
		runInTransaction,
		secret: config.auth.secret,
	});
	const auth = createIamAuth({
		accountGate: {
			findDeleted: accountDeletion.findDeleted,
			requestDeletion: (userId) => accountDeletion.request({ userId }),
			restorable: config.signIn.accountRestoreDays > 0,
		},
		appName: config.auth.appName,
		auditRepository: domains.audit,
		baseURL: config.auth.baseUrl,
		client,
		clientIpHeader: config.auth.clientIpHeader,
		cookieCacheSeconds: config.auth.cookieCacheSeconds,
		cookieDomain: config.auth.cookieDomain,
		db: client.db(config.auth.authDatabaseName ?? connection.name),
		logger,
		secret: config.auth.secret,
		sessionExpiresDays: config.auth.sessionExpiresDays,
		signIn,
		trustedOrigins: config.auth.trustedOrigins,
		trustedProxies: config.auth.trustedProxies,
	});
	return { accountDeletion, auth, domains, idempotencyStore, runInTransaction };
};
