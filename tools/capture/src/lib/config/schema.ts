import { z } from "zod";
import { APP_STEPS, DEMO_METHODS, DEVICE_KINDS, DRIVERS, FORMATS, TARGET_KINDS, THEMES } from "./constants.ts";

// The Zod schema mirrors the document for JSON Schema generation. Exact messages and cross-field rules
// live in validate.ts and sections/.
const targetShape = {
	nth: z.number().int().min(0).optional().describe("Which match, from 0."),
};
const targetSchema = z
	.union([
		z.strictObject({ id: z.string().describe("Element id."), ...targetShape }),
		z.strictObject({ label: z.string().describe("Accessible label."), ...targetShape }),
		z.strictObject({ text: z.string().describe("Visible text."), ...targetShape }),
	])
	.describe("Whitespace-trimmed, case-sensitive, whole-string target.");

const widenedTargetShape = {
	...targetShape,
	timeoutMs: z.number().int().min(1).max(600_000).optional().describe("Milliseconds to wait, default timeouts.step."),
};
const waitTargetSchema = z
	.union([
		z.strictObject({ id: z.string().describe("Element id."), ...widenedTargetShape }),
		z.strictObject({ label: z.string().describe("Accessible label."), ...widenedTargetShape }),
		z.strictObject({ text: z.string().describe("Visible text."), ...widenedTargetShape }),
	])
	.describe("Target to wait for.");

const stepSchema = z
	.union([
		z.strictObject({ do: z.string().describe("Named function in the project's harness.") }),
		z.strictObject({ open: z.string().describe("Route, path, page name or shell command, depending on the driver.") }),
		z.strictObject({ press: z.string().describe('Key such as "escape" or "cmd-shift-p".') }),
		z.strictObject({
			scroll: z
				.union([
					z.strictObject({
						by: z.number().min(-10_000).max(10_000).describe("Logical pixels, positive shows content further down."),
						in: targetSchema.optional().describe("Scrolling area target."),
					}),
					z.strictObject({
						in: targetSchema.optional().describe("Scrolling area target."),
						to: targetSchema.describe("Target to bring fully into view."),
					}),
				])
				.describe("Scroll by an amount or to a target."),
		}),
		z.strictObject({
			popup: z
				.union([
					z.string().describe("Extension page drawn as a toolbar popup, such as popup.html."),
					z.strictObject({
						dock: z.enum(["side"]).optional().describe("Draw it as a side panel."),
						page: z.string().describe("Extension page."),
						size: z.tuple([z.number().int().min(25).max(800), z.number().int().min(25).max(600)]).optional(),
					}),
				])
				.describe("Playwright with an extension only: draw an extension page over the web page."),
		}),
		z.strictObject({ tap: targetSchema }),
		z.strictObject({
			type: z
				.union([
					z.string().describe("Text typed at the focused field."),
					z.strictObject({
						into: targetSchema.optional().describe("Field to focus and replace."),
						text: z.string().describe("Text to type."),
					}),
				])
				.describe("Text to type."),
		}),
		z.strictObject({ wait: z.number().int().min(1).max(60_000).describe("Milliseconds.") }),
		z.strictObject({ waitFor: waitTargetSchema }),
	])
	.describe("One step map with exactly one step word.");

const deviceSchema = z
	.strictObject({
		emulator: z.string().optional().describe("AVD name; the only running emulator by default."),
		fontSize: z.number().int().min(8).max(64).optional().describe("Terminal font size in points, default 16."),
		kind: z.enum(DEVICE_KINDS).describe("Device kind."),
		posture: z.enum(["open", "closed"]).optional().describe("Duo posture, default closed for duo-closed, else open."),
		scale: z
			.union([z.literal(1), z.literal(2), z.literal(3)])
			.optional()
			.describe("Pixel scale, default 2."),
		simulator: z.string().optional().describe("Simulator family (iphone, ipad, duo) or exact simulator name."),
		size: z
			.tuple([z.number().int().min(1).max(10_000), z.number().int().min(1).max(10_000)])
			.optional()
			.describe("Logical size in pixels or terminal columns and rows."),
	})
	.describe("Named capture device.");

const serviceSchema = z
	.strictObject({
		args: z.array(z.string()).optional().describe("Executable arguments; with args the command is not run through a shell."),
		command: z.string().describe("Service command."),
		cwd: z.string().optional().describe("Folder from the project root, default the root."),
		env: z
			.record(z.string(), z.string().nullable())
			.optional()
			.describe("Service environment; null removes an inherited variable."),
		ports: z.array(z.number().int().min(1).max(65_535)).optional().describe("Extra ports that must be free before starting."),
		ready: z
			.union([
				z.strictObject({ log: z.string().describe("Plain text found in one output line.") }),
				z.strictObject({ url: z.string().describe("Local URL answering with status 200 to 399.") }),
			])
			.describe("How the service reports that it is ready."),
		timeoutMs: z.number().int().min(1000).max(7_200_000).optional().describe("Time to become ready, default 180000."),
	})
	.describe("Background service started before the app and stopped after.");

const profileSchema = z
	.strictObject({
		audio: z.enum(["none", "silent"]).optional().describe('Audio track; "silent" adds a silent stereo track. Not for gif.'),
		extends: z.string().describe("Preset or project profile this one extends."),
		fit: z.enum(["cover", "contain"]).optional().describe("How to fit the video when both width and height are set."),
		format: z.enum(FORMATS).optional().describe("Video format."),
		fps: z.number().int().min(1).max(60).optional().describe("Frames per second."),
		height: z.number().int().min(2).max(7680).optional().describe("Even output height."),
		maxMegabytes: z.number().int().min(1).max(10_000).optional().describe("Maximum file size, 1 MB = 1,000,000 bytes."),
		maxSeconds: z.number().min(0).max(600).optional().describe("Longest allowed video."),
		minSeconds: z.number().min(0).max(600).optional().describe("Shortest allowed video."),
		poster: z.boolean().optional().describe("Also write <profile>.jpg from the first frame."),
		quality: z.number().int().min(0).max(51).optional().describe("x264 CRF; not for gif."),
		width: z.number().int().min(2).max(7680).optional().describe("Even output width."),
	})
	.describe("A project video profile extending a preset or another profile.");

const journeySchema = z
	.strictObject({
		name: z.string().describe("Folder name for the journey's outputs."),
		outputs: z
			.array(
				z
					.strictObject({
						device: z.string().describe("Device name."),
						profile: z.string().describe("Preset or project profile."),
						theme: z.enum(THEMES).describe("Theme."),
					})
					.describe("One journey video output.")
			)
			.describe("One video file each."),
		steps: z.array(stepSchema).describe("Journey steps; the first must be open."),
	})
	.describe("A video tour.");

const screenSchema = z
	.strictObject({
		devices: z.array(z.string()).optional().describe("Device names, default all."),
		name: z.string().describe("File name without .png."),
		open: z.string().describe("Route, page name or shell command to open first."),
		sameAs: z.array(z.string()).optional().describe("Screens allowed to have the same picture."),
		sameInThemes: z.boolean().optional().describe("Allow light and dark to be the same picture."),
		steps: z.array(stepSchema).optional().describe("Steps run after open has settled."),
		themes: z.array(z.enum(THEMES)).optional().describe("Themes, default every configured theme."),
		waitMs: z.number().int().min(0).max(60_000).optional().describe("Wait after the last step, default 2000."),
	})
	.describe("A screenshot.");

const timeoutSchema = z
	.strictObject({
		overall: z.number().int().min(1000).max(7_200_000).optional().describe("One plan's time, default 1800000."),
		ready: z.number().int().min(1000).max(7_200_000).optional().describe("App readiness, default 30000."),
		shot: z.number().int().min(1000).max(7_200_000).optional().describe("One screenshot, default 10000."),
		startup: z.number().int().min(1000).max(7_200_000).optional().describe("Startup or build, default 600000 or 60000."),
		step: z.number().int().min(1000).max(7_200_000).optional().describe("One step, default 10000."),
	})
	.optional()
	.describe("Time limits in milliseconds.");

const demoSchema = z
	.strictObject({
		appId: z.string().optional().describe("Bundle ID or application ID of the demo build."),
		defines: z.record(z.string(), z.string()).optional().describe("Flutter compile-time defines."),
		env: z
			.record(z.string(), z.string().nullable())
			.optional()
			.describe("Environment for services, builds and the harness; null removes an inherited variable."),
		method: z.enum(DEMO_METHODS).describe("How the made-up data gets in."),
		seed: z.string().optional().describe("Playwright only: a JavaScript file run in the page before each job."),
		services: z.array(serviceSchema).optional().describe("Services started before the app and stopped after."),
		wipesAppData: z.boolean().describe("Whether the demo build clears the app's saved data."),
	})
	.describe("Where the made-up data comes from.");

export const captureSchema = z
	.strictObject({
		app: z.string().describe("Name used in the default output path."),
		demo: demoSchema,
		devices: z.record(z.string(), deviceSchema).describe("Named capture devices."),
		driver: z.enum(DRIVERS).describe("Capture driver."),
		harness: z
			.strictObject({
				args: z.array(z.string()).optional().describe("Executable arguments; without args the command runs through /bin/sh -c."),
				command: z.string().describe("Harness command."),
				cwd: z.string().optional().describe("Folder from the project root, default the root."),
				steps: z.array(z.enum(APP_STEPS)).optional().describe("Steps this harness can do; open is always included."),
				targets: z.array(z.enum(TARGET_KINDS)).optional().describe("Target kinds this harness can find; default id."),
			})
			.describe("The project's own protocol harness."),
		journeys: z.array(journeySchema).optional().describe("Video journeys."),
		maestro: z
			.strictObject({
				appFile: z.string().describe("The .app or .apk to install, from the project root."),
				build: z.string().optional().describe("Command run once before the devices through /bin/sh -c."),
			})
			.optional()
			.describe("Maestro driver options."),
		output: z.string().optional().describe("Output folder from the project root, default dist/<app>."),
		playwright: z
			.strictObject({
				baseUrl: z.string().optional().describe("Local base URL that open resolves against; required without extension."),
				extension: z.string().optional().describe("Folder of an unpacked browser extension, from the project root."),
				routes: z.record(z.string(), z.string()).optional().describe("URL to file from the project root, served from disk."),
			})
			.optional()
			.describe("Playwright driver options."),
		profiles: z.record(z.string(), profileSchema).optional().describe("Project video profiles."),
		screens: z.array(screenSchema).optional().describe("Screens to capture."),
		themes: z.array(z.enum(THEMES)).optional().describe("Themes to capture; light, then dark."),
		timeouts: timeoutSchema,
		vscode: z
			.strictObject({
				executable: z.string().optional().describe("VS Code's program; the installed one by default."),
				extension: z.string().describe("The built extension's folder, from the project root."),
				settings: z.record(z.string(), z.unknown()).optional().describe("VS Code settings for the temporary profile."),
				setup: z.string().optional().describe("Command run in the workspace copy before every job, through /bin/sh -c."),
				workspace: z.string().optional().describe("Folder copied for every job, from the project root."),
			})
			.optional()
			.describe("VS Code driver options."),
		version: z.literal(1).describe("Format version, 1."),
	})
	.describe("capture.yaml, format version 1.");
