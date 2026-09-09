import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [, , imageName] = process.argv;
const outputImageName = process.env.DOCKER_IMAGE_NAME ?? imageName;
const shouldPush = process.env.DOCKER_PUSH === "true";
const platforms = process.env.DOCKER_PLATFORMS ?? "linux/amd64";
const multiPlatformBuilder = "gentlemans-stack-multiarch";

if (!imageName) {
	throw new Error("Usage: node scripts/build-docker-image.mjs <image-name>");
}

if (shouldPush && !process.env.DOCKER_IMAGE_NAME) {
	throw new Error("Registry pushes require DOCKER_IMAGE_NAME to be set to a registry image.");
}

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

if (typeof version !== "string" || version.length === 0) {
	throw new Error("The service package.json must define a version.");
}

if (shouldPush && platforms.includes(",")) {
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
];

if (shouldPush && platforms.includes(",")) {
	dockerArguments.push("--builder", multiPlatformBuilder);
}

if (shouldPush) {
	dockerArguments.push("--push");
}

execFileSync("docker", dockerArguments, { stdio: "inherit" });
