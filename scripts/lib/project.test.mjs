import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { CONFIG_FILE, findProjectRoot, readProjectConfig, requireSetting } from "./project.mjs";

const UNKNOWN_KEY = /Unknown key "defaultapp" in gentlemans-stack\.config\.json/u;
const NOT_A_STRING = /"orgId" in gentlemans-stack\.config\.json must be a non-empty string/u;
const NOT_AN_OBJECT = /must hold a JSON object/u;
const MISSING_BUILDER = /set "dockerBuilder" in gentlemans-stack\.config\.json at the project root, or pass --builder <name>/u;

const temps = [];
after(() => {
	for (const dir of temps) {
		rmSync(dir, { force: true, recursive: true });
	}
});

const project = (config) => {
	const root = mkdtempSync(join(tmpdir(), "project-config-"));
	temps.push(root);
	if (config !== undefined) {
		writeFileSync(join(root, CONFIG_FILE), JSON.stringify(config));
	}
	return root;
};

describe("findProjectRoot", () => {
	it("walks up to the folder with pnpm-workspace.yaml", () => {
		const root = project();
		writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n");
		mkdirSync(join(root, "services", "api"), { recursive: true });

		assert.equal(findProjectRoot(join(root, "services", "api")), root);
	});

	it("stays where it started when there is no workspace file", () => {
		const root = project();

		assert.equal(findProjectRoot(root), root);
	});
});

describe("readProjectConfig", () => {
	it("is empty without the file", () => {
		assert.deepEqual(readProjectConfig(project()), {});
	});

	it("returns the settings", () => {
		const config = { defaultApp: "shop", dockerBuilder: "shop-multiarch", orgId: "com.shop" };

		assert.deepEqual(readProjectConfig(project(config)), config);
	});

	it("rejects an unknown key", () => {
		assert.throws(() => readProjectConfig(project({ defaultapp: "shop" })), UNKNOWN_KEY);
	});

	it("rejects a value that is not a non-empty string", () => {
		assert.throws(() => readProjectConfig(project({ orgId: "" })), NOT_A_STRING);
		assert.throws(() => readProjectConfig(project({ orgId: 1 })), NOT_A_STRING);
	});

	it("rejects a file that is not an object", () => {
		assert.throws(() => readProjectConfig(project([])), NOT_AN_OBJECT);
	});
});

describe("requireSetting", () => {
	it("returns the value", () => {
		const root = project({ dockerBuilder: "shop-multiarch" });

		assert.equal(requireSetting({ flag: "--builder <name>", key: "dockerBuilder", root }), "shop-multiarch");
	});

	it("names the key and the flag when the value is missing", () => {
		assert.throws(() => requireSetting({ flag: "--builder <name>", key: "dockerBuilder", root: project({}) }), MISSING_BUILDER);
	});
});
