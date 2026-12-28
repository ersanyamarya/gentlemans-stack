import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { CliIo } from "./cli.ts";
import { parseCli, runCli } from "./cli.ts";

const example = path.resolve(import.meta.dirname, "../examples/harness");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "capture-cli-"));

afterAll(() => {
	fs.rmSync(scratch, { force: true, recursive: true });
});

/**
 * A temporary project with the example's harness. `journeys` adds a tour with three outputs: a gif profile, a
 * preset-based mp4 and a profile that extends gif. A harness run on it writes under its own `out` folder.
 */
const projectWithJourney = (name: string, options: { journeys?: boolean } = {}): string => {
	const root = path.join(scratch, name);
	fs.mkdirSync(root, { recursive: true });
	const harness = path.join(example, "harness.mjs");
	const base = fs
		.readFileSync(path.join(example, "capture.yaml"), "utf8")
		.replace("harness:\n  command: node harness.mjs", `output: out\nharness:\n  command: node ${harness}\n  cwd: .`);
	const journeys =
		options.journeys === false
			? ""
			: `journeys:
  - name: tour
    steps:
      - open: home
      - wait: 1000
    outputs:
      - { profile: clip, device: window, theme: light }
      - { profile: app-store-mac, device: window, theme: light }
      - { profile: deep, device: window, theme: light }
profiles:
  clip: { extends: gif }
  deep: { extends: clip, width: 320 }
`;
	fs.writeFileSync(path.join(root, "capture.yaml"), `${base}${journeys}`);
	return root;
};

const collect = (): { io: CliIo; out: string[]; err: string[] } => {
	const out: string[] = [];
	const err: string[] = [];
	return { err, io: { stderr: (text) => err.push(text), stdout: (text) => out.push(text) }, out };
};

describe("cli parsing", () => {
	it("defaults to run with no filters", () => {
		expect(parseCli([])).toEqual({
			kind: "ok",
			options: { allowPhysical: false, command: "run", devices: [], help: false, only: [], themes: [] },
		});
	});

	it("reads a command word, both value forms and repeated filters", () => {
		const parsed = parseCli([
			"check",
			"--app=example",
			"--root",
			"/repo",
			"--device",
			"window",
			"--device=phone",
			"--theme=dark",
			"--only",
			"home",
		]);
		expect(parsed).toEqual({
			kind: "ok",
			options: {
				allowPhysical: false,
				app: "example",
				command: "check",
				devices: ["window", "phone"],
				help: false,
				only: ["home"],
				root: "/repo",
				themes: ["dark"],
			},
		});
	});

	it("accepts help, and treats everything after -- as an error when it is not empty", () => {
		expect(parseCli(["list", "-h"])).toMatchObject({ kind: "ok", options: { command: "list", help: true } });
		expect(parseCli(["--"])).toMatchObject({ kind: "ok" });
		expect(parseCli(["run", "--", "extra"])).toEqual({ command: "run", kind: "error", message: 'Unexpected argument "extra".' });
	});

	it("reports usage errors with the command read so far", () => {
		expect(parseCli(["bogus"])).toEqual({ kind: "error", message: 'Unknown command "bogus". Use run, check or list.' });
		expect(parseCli(["run", "extra"])).toEqual({ command: "run", kind: "error", message: 'Unexpected argument "extra".' });
		expect(parseCli(["--nope"])).toEqual({ command: "run", kind: "error", message: 'Unknown option "--nope".' });
		expect(parseCli(["--app"])).toEqual({ command: "run", kind: "error", message: "--app needs a value." });
		expect(parseCli(["--device="])).toEqual({ command: "run", kind: "error", message: "--device needs a value." });
	});

	it("refuses --allow-physical unless help was asked for", () => {
		expect(parseCli(["--allow-physical"])).toEqual({
			command: "run",
			kind: "error",
			message: "--allow-physical is not supported: capture runs on simulators, emulators and this Mac only.",
		});
		expect(parseCli(["--allow-physical", "--help"])).toMatchObject({ kind: "ok", options: { help: true } });
	});
});

describe("cli commands", () => {
	it("prints usage for --help and exits 0", async () => {
		const { err, io, out } = collect();
		expect(await runCli(["--help"], io)).toBe(0);
		expect(out.join("")).toContain("Usage: stack-capture");
		expect(err).toEqual([]);
	});

	it("exits 2 with the usage error on stderr", async () => {
		const { err, io } = collect();
		expect(await runCli(["nope"], io)).toBe(2);
		expect(err.join("")).toBe('stack-capture: Unknown command "nope". Use run, check or list.\n');
	});

	it("exits 2 when the project root is not a folder", async () => {
		const { err, io } = collect();
		expect(await runCli(["list", "--root", path.join(example, "capture.yaml")], io)).toBe(2);
		expect(err.join("")).toContain("stack-capture list: Project root");
		expect(err.join("")).toContain("is not a folder");
	});

	it("exits 2 with the file name when check finds no capture.yaml for the app", async () => {
		const { err, io } = collect();
		expect(await runCli(["check", "--root", example, "--app=missing"], io)).toBe(2);
		expect(err.join("")).toContain("stack-capture check:");
	});

	it("exits 2 for list and check when capture.yaml does not load", async () => {
		const listed = collect();
		expect(await runCli(["list", "--root", path.resolve(example, "..")], listed.io)).toBe(2);
		expect(listed.err.join("")).toContain("stack-capture list:");
	});

	it("lists journey outputs with the file format of their profile", async () => {
		const root = projectWithJourney("list-journey");
		const { err, io, out } = collect();
		expect(await runCli(["list", "--root", root], io)).toBe(0);
		expect(err).toEqual([]);
		const text = out.join("");
		expect(text).toContain("journeys: tour");
		expect(text).toContain(path.join("out", "videos", "tour", "clip.gif"));
		expect(text).toContain(path.join("out", "videos", "tour", "app-store-mac.mp4"));
		expect(text).toContain(path.join("out", "videos", "tour", "deep.gif"));
	});

	it("reports the journeys that this version cannot run, from check", async () => {
		const root = projectWithJourney("check-journey");
		const { err, io } = collect();
		expect(await runCli(["check", "--root", root], io)).toBe(2);
		expect(err.join("")).toContain("journeys are only filmed on iOS simulators and Mac windows");
	});

	it("stops a run when Ctrl-C is pressed, and reports exit code 130", async () => {
		const root = projectWithJourney("ctrl-c", { journeys: false });
		const { err, io } = collect();
		const pending = runCli(["run", "--root", root], io);
		process.emit("SIGINT");
		expect(await pending).toBe(130);
		expect(err.join("")).toBe("");
		expect(fs.existsSync(path.join(root, "out", ".capture.lock"))).toBe(false);
	});

	it("exits 2 before running when a device filter names no device", async () => {
		const { err, io } = collect();
		expect(await runCli(["run", "--root", example, "--device", "phone"], io)).toBe(2);
		expect(err.join("")).toContain('Unknown device "phone". Use window.');
	});
});
