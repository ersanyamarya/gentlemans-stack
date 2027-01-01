import { parseArgs } from "node:util";
import { createMongoDBConnector } from "@gentlemans-stack/mongodb-connector";
import { createTodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { createWorkspaceDomainRepository, getWorkspaceModel } from "@gentlemans-stack/workspace-domain";
import { initLogger, log as topLogger } from "evlog";
import { loadMigrationConfig } from "./lib/config";
import { createOrphanedTodoPurge } from "./lib/purge-orphaned-todos";

// A job run by hand or by a scheduler (`dist/purge-todos.js`). It only reports unless it gets `--apply`.
const purgeTodos = async () => {
	// Strict: a mistyped flag fails instead of being ignored.
	const { values } = parseArgs({ options: { apply: { default: false, type: "boolean" } } });
	// The same database settings as a migration: nothing else of the service is needed.
	const config = loadMigrationConfig();
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		pretty: config.isDevelopment,
	});
	const connector = createMongoDBConnector(topLogger, {
		name: "todo-service-purge-mongodb",
		// Primary only: a replica that lags behind would report a new workspace as gone.
		options: { dbName: config.mongoDbName, readPreference: "primary", serverSelectionTimeoutMS: 5000 },
		uri: config.mongoUri,
	});
	await connector.connect();
	try {
		const connection = connector.getConnection();
		// IAM owns the workspaces. This only reads them, as the service does for roles.
		const workspaces = createWorkspaceDomainRepository(connection, topLogger);
		const purge = createOrphanedTodoPurge({
			findWorkspace: workspaces.findById,
			hasAnyWorkspace: async () => (await getWorkspaceModel(connection).exists({})) !== null,
			todos: createTodoDomainRepository(connection, topLogger),
		});
		const { deleted, orphans } = await purge({ apply: values.apply });
		topLogger.info({
			deleted,
			message: values.apply
				? "Purged the todos of deleted workspaces."
				: "Dry run: nothing was deleted. Run again with --apply to delete.",
			orphans,
		});
	} finally {
		await connector.disconnect();
	}
};

purgeTodos().catch((error: unknown) => {
	topLogger.error({ error: error instanceof Error ? error.message : String(error), message: "todo-service purge failed." });
	process.exitCode = 1;
});
