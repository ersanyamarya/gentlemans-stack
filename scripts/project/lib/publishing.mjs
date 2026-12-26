/**
 * Stop a copy of the stack from publishing the stack's packages: they lose the publish tag, the targets that build and check
 * what npm gets, their changelogs and the README lines that run those targets, and become private.
 *
 * Used by: `scripts/project/init-project.mjs`.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { workspacePackages } from "../../lib/workspace.mjs";

const PUBLISH_TAG = "publish:npm";
const PUBLISH_TARGETS = ["build", "kit-smoke", "nx-release-publish", "outside-smoke", "pack-smoke"];

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
/** Drop the README lines that run a removed target, which `docs-lint` would report. */
const dropCommands = (file, project) => {
	if (!existsSync(file)) {
		return;
	}
	const removed = new RegExp(
		`pnpm nx (run )?${project}:(${PUBLISH_TARGETS.join("|")})\\b|pnpm nx (${PUBLISH_TARGETS.join("|")}) ${project}\\b`,
		"u"
	);
	const lines = readFileSync(file, "utf8").split("\n");
	writeFileSync(file, lines.filter((line) => !removed.test(line)).join("\n"));
};

const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, "\t")}\n`);

/** The folders that were changed, relative to `root`. */
export const stopPublishing = (root) =>
	[...workspacePackages(root).values()]
		.flatMap(({ dir, manifest }) => {
			const file = join(dir, "project.json");
			const project = existsSync(file) ? readJson(file) : undefined;
			if (!project?.tags?.includes(PUBLISH_TAG)) {
				return [];
			}
			const targets = Object.entries(project.targets ?? {}).filter(([name]) => !PUBLISH_TARGETS.includes(name));
			writeJson(file, {
				...project,
				tags: project.tags.filter((tag) => tag !== PUBLISH_TAG),
				targets: Object.fromEntries(targets),
			});
			writeJson(join(dir, "package.json"), { ...manifest, private: true });
			rmSync(join(dir, "CHANGELOG.md"), { force: true });
			dropCommands(join(dir, "README.md"), project.name ?? manifest.name.split("/").at(-1));
			return [relative(root, dir)];
		})
		.sort();
