import { parseArgs } from "node:util";
import { migrateDatabase } from "@gentlemans-stack/mongodb-connector/migrations";
import { workspaceMigrations } from "@gentlemans-stack/workspace-domain";
import { initLogger, log as topLogger } from "evlog";
import { loadMigrationConfig } from "./lib/config";

// Its own deploy step (`dist/migrate.js`), run before the new version takes traffic. The service never runs it.
const migrate = async () => {
	// Strict: a mistyped `--dry-run` fails instead of changing data.
	const { values } = parseArgs({ options: { "dry-run": { default: false, type: "boolean" } } });
	const config = loadMigrationConfig();
	initLogger({
		env: { service: config.service.name, version: config.service.version },
		minLevel: config.logLevel,
		pretty: config.isDevelopment,
	});
	await migrateDatabase({
		databaseName: config.mongoDbName,
		dryRun: values["dry-run"],
		logger: topLogger,
		migrations: workspaceMigrations,
		// Names this list's lock and records in the database: never change it.
		scope: "iam-service",
		uri: config.mongoUri,
	});
};

migrate().catch((error: unknown) => {
	topLogger.error({ error: error instanceof Error ? error.message : String(error), message: "iam-service migration failed." });
	process.exitCode = 1;
});
