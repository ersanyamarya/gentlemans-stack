const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { setUpGradle, setUpXcodeProject } = require("./native-setup");

const TEMPLATE_CHANGED = /does not look as expected|no build configurations/u;

const configuration = (id, name, settings) =>
	`\t\t${id} /* ${name} */ = {\n\t\t\tisa = XCBuildConfiguration;\n\t\t\tbuildSettings = {\n${settings}\t\t\t};\n\t\t\tname = ${name};\n\t\t};\n`;

const PROJECT_ID = "A".repeat(24);
const APP_ID = "B".repeat(24);
const project = [
	"/* Begin PBXNativeTarget section */",
	"\t\tCCCC /* Runner */ = {\n\t\t\tisa = PBXNativeTarget;\n\t\t\tbuildPhases = (\n\t\t\t);\n\t\t};",
	"/* Begin PBXShellScriptBuildPhase section */",
	configuration(PROJECT_ID, "Release", ""),
	configuration(APP_ID, "Debug", "\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.acme.myApp;\n"),
	'\t\tDDDD /* Build configuration list for PBXNativeTarget "Runner" */ = {',
	"\t\t\tbuildConfigurations = (",
	`\t\t\t\t${APP_ID} /* Debug */,`,
	"\t\t\t);",
	"",
].join("\n");

const options = { bundleId: "com.acme.myApp", packageName: "my_app" };

describe("setUpXcodeProject", () => {
	it("copies every configuration per flavor, and gives only the app target its ID and name", () => {
		const text = setUpXcodeProject(project, { ...options, platform: "ios" });
		for (const name of ["Release-development", "Release-production", "Debug-development", "Debug-production"]) {
			assert.ok(text.includes(`name = "${name}";`), name);
		}
		assert.equal(text.match(/PRODUCT_BUNDLE_IDENTIFIER = com\.acme\.myApp\.dev;/gu).length, 1);
		assert.equal(text.match(/APP_NAME_SUFFIX = /gu).length, 2);
		assert.equal(text.match(/\/\* Debug-development \*\/,/gu).length, 1);
		assert.ok(text.includes("/* Check production config */,"));
		assert.equal(setUpXcodeProject(project, { ...options, platform: "ios" }), text);
	});

	it("names the macOS development app apart", () => {
		const text = setUpXcodeProject(project, { ...options, platform: "macos" });
		assert.equal(text.match(/PRODUCT_NAME = my_app_dev;/gu).length, 1);
	});

	it("stops when the project is not what flutter create writes", () => {
		assert.throws(() => setUpXcodeProject("", { ...options, platform: "ios" }), TEMPLATE_CHANGED);
	});
});

describe("setUpGradle", () => {
	it("stops when the gradle file is not what flutter create writes", () => {
		assert.throws(() => setUpGradle("android {\n}\n", "My App"), TEMPLATE_CHANGED);
	});
});
