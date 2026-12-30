import type { Migration } from "@gentlemans-stack/mongodb-connector/migrations";

/** The changes to stored workspaces, oldest first. Add new ones at the end; never change or remove one that has run. */
export const workspaceMigrations: Migration[] = [
	{
		id: "2026-12-29-workspace-version",
		up: async ({ db }) => {
			// Null also matches a missing field. A record edited meanwhile already has a version, so it is left alone.
			await db.collection("workspaces").updateMany({ version: null }, { $set: { version: 0 } });
		},
	},
];
