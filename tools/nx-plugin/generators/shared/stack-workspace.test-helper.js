const STACK_PACKAGES = [
	"connectors/connector-factory",
	"connectors/mongodb-connector",
	"libs/app-errors",
	"libs/auth",
	"libs/auth-iam",
	"libs/cache",
	"libs/configuration",
	"libs/contract-kit",
	"libs/observability",
	"libs/rate-limit",
	"libs/server-setup",
	"libs/test-support",
];
const STACK_SCRIPTS = ["platforms/gcp/cloud-run/deploy-cloud-run.sh", "scripts/docker/build-docker-image.mjs"];

/** Make a generator test tree look like the stack's own workspace. `except` leaves out a package the test generates. */
const seedStackWorkspace = (tree, { except = [] } = {}) => {
	tree.write("package.json", '{"name":"@gentlemans-stack/source","devDependencies":{}}\n');
	for (const folder of STACK_PACKAGES.filter((name) => !except.includes(name))) {
		tree.write(`${folder}/package.json`, `{"name":"@gentlemans-stack/${folder.split("/").at(-1)}"}\n`);
	}
	for (const file of STACK_SCRIPTS) {
		tree.write(file, "");
	}
	return tree;
};

module.exports = { seedStackWorkspace };
