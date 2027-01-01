/**
 * Build, and optionally push, a service's Docker image.
 *
 * Tags the image `latest` and with the package version. Environment variables: `DOCKER_IMAGE_NAME` (the registry image name,
 * which also enables pushing), `DOCKER_PUSH` (`true` to push), `DOCKER_PLATFORMS` (default `linux/amd64`) and `DOCKER_EXTRA_TAG`
 * (one more tag, such as a commit SHA).
 *
 * Used by: the `docker:build` target of `todo-service`, `iam-service`, `todo-ui` and `todo-mobile`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { findProjectRoot, requireSetting } from "../lib/project.mjs";

const HELP = {
	description: "Build (and optionally push) a service's Docker image, tagged with `latest` and the package version.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Builder for multi-platform pushes (default: dockerBuilder in the config).", flag: "--builder <name>" },
		{ description: "Env var. Registry image name; also enables --push.", flag: "DOCKER_IMAGE_NAME" },
		{ description: "Env var. Push the built image when set to 'true'.", flag: "DOCKER_PUSH" },
		{ description: "Env var. Comma-separated build platforms (default: linux/amd64).", flag: "DOCKER_PLATFORMS" },
		{
			description: "Env var. One more tag to put on the image next to `latest` and the version, such as a commit SHA.",
			flag: "DOCKER_EXTRA_TAG",
		},
	],
	usage: "node scripts/docker/build-docker-image.mjs <image-name> [--builder <name>]",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

const args = process.argv.slice(2);
const builderFlag = args.indexOf("--builder");
const [imageName] = args.filter((_, index) => builderFlag === -1 || (index !== builderFlag && index !== builderFlag + 1));
const outputImageName = process.env.DOCKER_IMAGE_NAME ?? imageName;
const shouldPush = process.env.DOCKER_PUSH === "true";
const platforms = process.env.DOCKER_PLATFORMS ?? "linux/amd64";
const extraTag = process.env.DOCKER_EXTRA_TAG;

if (!imageName) {
	throw new Error("Usage: node scripts/docker/build-docker-image.mjs <image-name>");
}

if (shouldPush && !process.env.DOCKER_IMAGE_NAME) {
	throw new Error("Registry pushes require DOCKER_IMAGE_NAME to be set to a registry image.");
}

// A Flutter app has no package.json. Its build number (`+6`) is left out: a Docker tag cannot hold a plus sign.
const version = existsSync("package.json")
	? JSON.parse(readFileSync("package.json", "utf8")).version
	: readFileSync("pubspec.yaml", "utf8").match(/^version:\s*(?<version>[^\s+]+)/mu)?.groups.version;

if (typeof version !== "string" || version.length === 0) {
	throw new Error("The package.json or pubspec.yaml must define a version.");
}

let multiPlatformBuilder;
if (shouldPush && platforms.includes(",")) {
	multiPlatformBuilder =
		(builderFlag === -1 ? undefined : args[builderFlag + 1]) ??
		requireSetting({ flag: "--builder <name>", key: "dockerBuilder", root: findProjectRoot() });
	let builderReady = false;

	try {
		const builderDetails = execFileSync("docker", ["buildx", "inspect", multiPlatformBuilder], { encoding: "utf8" });
		builderReady = builderDetails.includes("Driver: docker-container");
	} catch {
		builderReady = false;
	}

	if (!builderReady) {
		try {
			execFileSync("docker", ["buildx", "rm", "--force", multiPlatformBuilder], { stdio: "inherit" });
		} catch {
			// The builder does not exist yet.
		}
		execFileSync("docker", ["buildx", "create", "--name", multiPlatformBuilder, "--driver", "docker-container", "--use"], {
			stdio: "inherit",
		});
	}
}

const dockerCommand = shouldPush || platforms.includes(",") ? "buildx" : "build";
const dockerArguments = [
	dockerCommand,
	...(dockerCommand === "buildx" ? ["build"] : []),
	"--platform",
	platforms,
	".",
	"--tag",
	`${outputImageName}:latest`,
	"--tag",
	`${outputImageName}:${version}`,
	...(extraTag ? ["--tag", `${outputImageName}:${extraTag}`] : []),
];

if (shouldPush && platforms.includes(",")) {
	dockerArguments.push("--builder", multiPlatformBuilder);
}

if (shouldPush) {
	dockerArguments.push("--push");
}

execFileSync("docker", dockerArguments, { stdio: "inherit" });
