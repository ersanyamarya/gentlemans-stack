const STACK_PACKAGES = [
	"connectors/connector-factory",
	"connectors/mongodb-connector",
	"libs/app-errors",
	"libs/auth",
	"libs/auth-iam",
	"libs/cache",
	"libs/configuration",
	"libs/contract-kit",
	"libs/idempotency",
	"libs/observability",
	"libs/rate-limit",
	"libs/server-setup",
	"libs/test-support",
];
const SCRIPTS = [
	"platforms/gcp/cloud-run/deploy-cloud-run.sh",
	"scripts/checks/check-built-links.mjs",
	"scripts/checks/docs-lint.mjs",
	"scripts/checks/serve-static.mjs",
	"scripts/docker/build-docker-image.mjs",
	"scripts/flutter/prepare-web-deploy.mjs",
	"scripts/docker/run-docker-image.mjs",
	"scripts/flutter/build-check.mjs",
	"scripts/flutter/build-bundles.mjs",
	"scripts/flutter/build-release.mjs",
	"scripts/flutter/codegen.mjs",
	"scripts/flutter/generate-assets.mjs",
	"scripts/flutter/rename-app.mjs",
	"scripts/flutter/run-all.mjs",
	"scripts/flutter/sync-api-schema.mjs",
	"scripts/observability/decode-stack.mjs",
	"scripts/observability/keep-source-maps.mjs",
	"ui-libs/design-tokens/scripts/generate.mjs",
];
const TOKENS = {
	font: {
		emoji: { family: "Noto Emoji", files: [{ file: "NotoEmoji-Medium.ttf", weight: 500 }] },
		mono: { family: "JetBrains Mono", files: [{ file: "JetBrainsMono-Medium.ttf", weight: 500 }] },
		sans: {
			family: "Inter",
			files: [
				{ file: "Inter-Medium.ttf", weight: 500 },
				{ file: "Inter-Bold.ttf", weight: 700 },
			],
		},
	},
};

/** Make a generator test tree look like the stack's own workspace. `except` leaves out a package the test generates. */
const seedStackWorkspace = (tree, { except = [] } = {}) => {
	const manifest = tree.exists("package.json") ? JSON.parse(tree.read("package.json", "utf8")) : { devDependencies: {} };
	tree.write("package.json", `${JSON.stringify({ ...manifest, name: "@gentlemans-stack/source" })}\n`);
	for (const folder of STACK_PACKAGES.filter((name) => !except.includes(name))) {
		tree.write(`${folder}/package.json`, `{"name":"@gentlemans-stack/${folder.split("/").at(-1)}"}\n`);
	}
	for (const file of SCRIPTS) {
		tree.write(file, "");
	}
	tree.write("tools/brand-assets/package.json", '{"name":"@gentlemans-stack/brand-assets"}\n');
	tree.write("ui-libs/design-tokens/src/tokens.json", JSON.stringify(TOKENS));
	tree.write("gentlemans-stack.config.json", '{"orgId":"com.gentlemansstack"}\n');
	return tree;
};

module.exports = { seedStackWorkspace };
