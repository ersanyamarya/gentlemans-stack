import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { docsPlan, renderTemplate } from "./lib/docs.mjs";
import { identityPlan } from "./lib/identity.mjs";
import { installFromNpm, publishedPackages } from "./lib/packages.mjs";
import { applyPlan, mergePlans } from "./lib/plan.mjs";
import { productPlan } from "./lib/product.mjs";
import { removeReleaseFlow } from "./lib/publishing.mjs";
import { applyScripts } from "./lib/scripts.mjs";
import { apiTemplates, signInPlan, signInReferences, toApiService } from "./lib/sign-in.mjs";
import { isStackFile } from "./lib/stack-files.mjs";

const REPO = resolve(dirname(import.meta.filename), "..", "..");
const UNKNOWN_BLOCK = /means nothing/u;
const NO_WORKSPACES = /leaves out workspaces/u;
const NO_IDENTITY = /The web product signs in with better-auth/u;
const planFor = (dropExample) =>
	mergePlans(identityPlan("better-auth"), productPlan, docsPlan(REPO), signInPlan({ dropExample, root: REPO }));

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8" })
	.split("\0")
	.filter((file) => file && existsSync(join(REPO, file)) && lstatSync(join(REPO, file)).isFile());
const roots = [];
after(() => {
	for (const root of roots) {
		rmSync(root, { force: true, recursive: true });
	}
});
/** A copy of this repository with the lists applied, as `init-project` applies them, up to the rename. */
const project = (dropExample) => {
	const root = mkdtempSync(join(tmpdir(), "sign-in-"));
	roots.push(root);
	for (const file of files) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		cpSync(join(REPO, file), join(root, file));
	}
	const plan = planFor(dropExample);
	const templates = dropExample ? apiTemplates(root) : undefined;
	const published = publishedPackages(root).filter(({ dir }) => !plan.paths.includes(dir));
	applyPlan({ plan, root });
	installFromNpm({ packages: published, root, version: "1.0.0" });
	removeReleaseFlow(root);
	applyScripts({ removed: plan.paths, root });
	if (templates) {
		toApiService({ root, templates });
	}
	return root;
};
const read = (root, file) => readFileSync(join(root, file), "utf8");

for (const [name, dropExample] of [
	["with the example", false],
	["without the example", true],
]) {
	describe(`--no-sign-in ${name}`, () => {
		const root = project(dropExample);
		const service = dropExample ? "api-service" : "todo-service";

		it("finds every path and text in this repository", () => {
			assert.doesNotThrow(() => applyPlan({ plan: planFor(dropExample), root: REPO, write: false }));
		});

		it("leaves no sign-in or workspaces", () => {
			// The docs site and the stack's own scripts go in other steps of init-project, as do the dependencies nothing uses
			// any more and the launch entries of projects that are gone.
			const later = [".fallowrc.json", ".vscode/launch.json", "package.json", "pnpm-workspace.yaml"];
			const elsewhere = ["apps/docs/", "scripts/"];
			const kept = files.filter(
				(file) =>
					existsSync(join(root, file)) &&
					!(later.includes(file) || elsewhere.some((dir) => file.startsWith(dir)) || isStackFile(file)) &&
					!file.startsWith(".github/workflows/identity") &&
					!file.startsWith(".github/workflows/docs")
			);
			// Written from templates later, over these.
			const rewritten = new Set(["README.md", "AGENTS.md"]);
			assert.deepEqual(signInReferences({ files: kept.filter((file) => !rewritten.has(file)), root }), []);
		});

		it("keeps the migration step only in a service with a database", () => {
			const { build, migrate } = JSON.parse(read(root, `services/${service}/package.json`)).nx.targets;
			const kept = !dropExample;
			assert.equal(existsSync(join(root, "services", service, "src/migrate.ts")), kept);
			assert.equal(migrate !== undefined, kept);
			assert.equal(build.options.additionalEntryPoints.includes(`services/${service}/src/migrate.ts`), kept);
			assert.equal(read(root, `services/${service}/Dockerfile`).includes("migrate"), kept);
			assert.equal(read(root, `services/${service}/vitest.config.mts`).includes("migrate"), kept);
		});

		it("keeps one service and every other service of the compose file", () => {
			assert.ok(existsSync(join(root, "services", service)));
			assert.ok(!existsSync(join(root, "services/iam-service")));
			const compose = read(root, "LOCAL_INFRA/docker-compose.yml");
			assert.ok(!compose.includes("mailpit:"));
			for (const kept of ["mongodb", "redis", "lgtm", "otel-collector"]) {
				assert.match(compose, new RegExp(`^ {2}${kept}:$`, "mu"));
			}
		});

		it("points the root references only at projects that are there", () => {
			const gone = JSON.parse(read(root, "tsconfig.json")).references.filter(({ path }) => !existsSync(join(root, path)));
			// The docs site is removed by init-project itself.
			assert.deepEqual(
				gone.filter(({ path }) => path !== "./apps/docs"),
				[]
			);
		});
	});
}

describe("the templates' blocks", () => {
	const template =
		"<!-- sign-in -->\na\n<!-- /sign-in -->\n<!-- no-sign-in -->\nb\n<!-- /no-sign-in -->\n<!-- api -->\nc\n<!-- /api -->\n";

	it("keeps what fits the answers", () => {
		assert.equal(renderTemplate(template, { dropExample: true, values: {} }), "a\n");
		assert.equal(renderTemplate(template, { dropExample: false, signIn: false, values: {} }), "b\n");
		assert.equal(renderTemplate(template, { dropExample: true, signIn: false, values: {} }), "b\nc\n");
	});

	it("refuses a block it does not know", () => {
		assert.throws(() => renderTemplate("<!-- nope -->\n<!-- /nope -->\n", { dropExample: false, values: {} }), UNKNOWN_BLOCK);
	});
});

describe("init-project --no-sign-in", () => {
	const run = (...args) =>
		execFileSync("node", [join(REPO, "scripts/project/init-project.mjs"), "--yes", "--dry-run", "--slug", "acme", ...args], {
			encoding: "utf8",
			stdio: "pipe",
		});

	it("is off unless asked for", () => {
		assert.equal(JSON.parse(run()).signIn, true);
		assert.equal(JSON.parse(run("--no-sign-in")).signIn, false);
	});

	for (const [flags, message] of [
		[["--workspace-name", "team"], NO_WORKSPACES],
		[["--identity", "firebase"], NO_IDENTITY],
	]) {
		it(`refuses ${flags.join(" ")}`, () => {
			assert.throws(() => run("--no-sign-in", ...flags), message);
		});
	}
});
