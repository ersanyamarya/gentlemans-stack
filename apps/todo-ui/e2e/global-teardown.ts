import { readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { request } from "@playwright/test";
import { deleteAccountAndData } from "./cleanup";
import { CREATED_ACCOUNTS_DIR, STORAGE_STATE } from "./env";

/**
 * Deletes every account the run created (`signUp` keeps one session file per account) with its todos and workspaces, then the
 * session files. A failure is reported and does not fail the run: the tests have already passed or failed, and a leftover
 * `e2e-*@example.com` account is clutter, not a defect. Order does not matter: deleting a workspace drops the other members'
 * membership, and an account that is already gone counts as done.
 */
const globalTeardown = async () => {
	let files: string[] = [];
	try {
		files = readdirSync(CREATED_ACCOUNTS_DIR).filter((name) => name.endsWith(".json"));
	} catch {
		// Nothing was created.
	}
	const results = await Promise.all(
		files.map(async (file) => {
			const api = await request.newContext({ storageState: path.join(CREATED_ACCOUNTS_DIR, file) });
			try {
				return { deleted: await deleteAccountAndData(api) };
			} catch (error) {
				return { error: error instanceof Error ? error.message : "unknown error" };
			} finally {
				await api.dispose();
			}
		})
	);
	rmSync(CREATED_ACCOUNTS_DIR, { force: true, recursive: true });
	rmSync(STORAGE_STATE, { force: true });

	const failures = results.flatMap((result) => ("error" in result ? [result.error] : []));
	if (failures.length > 0) {
		console.warn(
			`e2e cleanup: ${failures.length} of ${files.length} accounts were not fully deleted (${[...new Set(failures)].join("; ")}).`
		);
	}
	const deleted = results.filter((result) => "deleted" in result && result.deleted).length;
	console.log(`e2e cleanup: deleted ${deleted} of ${files.length} accounts the run created; the rest were already gone.`);
};

export default globalTeardown;
