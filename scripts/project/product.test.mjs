import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { appWithoutExamplePlan, guestPlan } from "./lib/app.mjs";
import { docsPlan } from "./lib/docs.mjs";
import { examplePlan, sharedExamplePlan } from "./lib/example.mjs";
import { identityPlan } from "./lib/identity.mjs";
import { publishedPackages } from "./lib/packages.mjs";
import { applyPlan, mergePlans } from "./lib/plan.mjs";
import { flutterReferences, productPlan } from "./lib/product.mjs";
import { removeReleaseFlow } from "./lib/publishing.mjs";
import { applyScripts } from "./lib/scripts.mjs";
import { isStackFile } from "./lib/stack-files.mjs";

const REPO = resolve(dirname(import.meta.filename), "..", "..");
const GUESTS_OFF = /const allowGuests = false;/u;
const PLANS = {
	"the web product": mergePlans(identityPlan("better-auth"), productPlan, docsPlan(REPO)),
	"the web product without the example": mergePlans(identityPlan("better-auth"), productPlan, docsPlan(REPO), examplePlan),
};

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8" })
	.split("\0")
	.filter((file) => file && existsSync(join(REPO, file)) && lstatSync(join(REPO, file)).isFile());
const roots = [];
after(() => {
	for (const root of roots) {
		rmSync(root, { force: true, recursive: true });
	}
});
const copy = () => {
	const root = mkdtempSync(join(tmpdir(), "product-"));
	roots.push(root);
	for (const file of files) {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		cpSync(join(REPO, file), join(root, file));
	}
	return root;
};

const APP_PLANS = {
	"the app product": mergePlans(identityPlan("firebase"), guestPlan(false)),
	"the app product without the example": mergePlans(
		identityPlan("firebase"),
		guestPlan(true),
		sharedExamplePlan,
		appWithoutExamplePlan(REPO)
	),
};

describe("the app product's lists", () => {
	for (const [name, plan] of Object.entries(APP_PLANS)) {
		it(`finds every path and text of ${name} in this repository, and keeps the app and the site`, () => {
			const root = copy();

			applyPlan({ plan, root });
			applyScripts({ removed: plan.paths, root, write: false });

			assert.equal(existsSync(join(root, "apps/todo-mobile/pubspec.yaml")), true);
			assert.equal(existsSync(join(root, "apps/todo-site/package.json")), true);
			assert.equal(existsSync(join(root, "apps/todo-ui")), false);
		});
	}

	it("writes the guest setting", () => {
		const root = copy();

		applyPlan({ plan: APP_PLANS["the app product"], root });

		const config = readFileSync(join(root, "apps/todo-mobile/lib/core/config/guest_config.dart"), "utf8");
		assert.match(config, GUESTS_OFF);
	});
});

describe("the web product's lists", () => {
	for (const [name, plan] of Object.entries(PLANS)) {
		it(`finds every path and text of ${name} in this repository`, () => {
			assert.doesNotThrow(() => applyPlan({ plan, root: REPO, write: false }));
		});

		it(`leaves ${name} for the script list, with no Flutter reference`, () => {
			const root = copy();
			// The published packages and the docs site go in other steps of init-project.
			const elsewhere = [...publishedPackages(root).map(({ dir }) => dir), "apps/docs", "scripts"];

			applyPlan({ plan, root });
			removeReleaseFlow(root);
			applyScripts({ removed: plan.paths, root });

			const kept = files.filter(
				(file) => existsSync(join(root, file)) && !elsewhere.some((dir) => file === dir || file.startsWith(`${dir}/`))
			);
			const left = flutterReferences({ files: kept.filter((file) => !isStackFile(file)), root });
			assert.deepEqual(left, []);
		});
	}

	it("keeps the web app and takes the todo parts out of it", () => {
		const root = copy();

		applyPlan({ plan: PLANS["the web product without the example"], root });

		assert.equal(existsSync(join(root, "apps/todo-ui/src/routes/dashboard/home.tsx")), true);
		assert.equal(existsSync(join(root, "apps/todo-ui/src/features/todos")), false);
		assert.equal(existsSync(join(root, "services/todo-service")), false);
		for (const locale of ["de", "en"]) {
			const messages = JSON.parse(readFileSync(join(root, `apps/todo-ui/messages/${locale}.json`), "utf8"));
			assert.deepEqual(
				Object.keys(messages).filter((key) => key.includes("todo")),
				[]
			);
			assert.ok(messages.home_title && messages.home_intro && messages.nav_home);
		}
	});
});
