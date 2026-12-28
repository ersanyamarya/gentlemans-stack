import type { ProgramRunner } from "./program.ts";
import { runProgram } from "./program.ts";

/** The iPhone, iPad and iPhone Duo families that `simulator` names (SPEC 3.6). */
export type SimulatorFamily = "duo" | "ipad" | "iphone";

export type Simulator = { readonly family: SimulatorFamily; readonly name: string; readonly udid: string };

/** What a device asks for: a family (`iphone`, `ipad`, `duo`) or one exact simulator name. */
export type SimulatorWanted = { family: SimulatorFamily } | { name: string };

const PHONE_OR_TABLET = /iPhone|iPad/u;
const IPAD = /ipad/iu;
const DUO = /duo/iu;

const FAMILY_LABEL: Record<SimulatorFamily, string> = { duo: "iPhone Duo", ipad: "iPad", iphone: "iPhone" };

type SimctlDevice = { name: string; udid: string };

export const familyOf = (name: string): SimulatorFamily => {
	if (DUO.test(name)) {
		return "duo";
	}
	return IPAD.test(name) ? "ipad" : "iphone";
};

/** The iPhone, iPad and Duo simulators that `xcrun simctl` lists for `which`. Physical devices never appear here. */
export const listSimulators = (which: "available" | "booted", run: ProgramRunner = runProgram): Simulator[] => {
	const result = run("xcrun", ["simctl", "list", "devices", which, "-j"]);
	if (result.error !== undefined) {
		throw new Error("xcrun is not installed. Install Xcode, then run: xcode-select --install");
	}
	if (result.status !== 0) {
		throw new Error(result.stderr || "Failed to run `xcrun simctl list devices`. Xcode must be installed.");
	}
	const groups = (JSON.parse(result.stdout) as { devices: Record<string, SimctlDevice[]> }).devices;
	return Object.values(groups)
		.flat()
		.filter((device) => PHONE_OR_TABLET.test(device.name))
		.map((device) => ({ family: familyOf(device.name), name: device.name, udid: device.udid }));
};

const matches = (simulator: Simulator, wanted: SimulatorWanted): boolean =>
	"name" in wanted ? simulator.name === wanted.name : simulator.family === wanted.family;

const describeWanted = (wanted: SimulatorWanted): string =>
	"name" in wanted ? `simulator "${wanted.name}"` : `${FAMILY_LABEL[wanted.family]} simulator`;

/**
 * Finds the one booted simulator a device means. It never boots, creates or erases one: none booted names the command
 * that boots the first installed simulator of that family, and several matches stop the run (SPEC 5.3).
 */
export const findBootedSimulator = (device: string, wanted: SimulatorWanted, run: ProgramRunner = runProgram): Simulator => {
	const booted = listSimulators("booted", run).filter((simulator) => matches(simulator, wanted));
	if (booted.length === 1) {
		return booted[0] as Simulator;
	}
	if (booted.length > 1) {
		const names = booted.map((simulator) => simulator.name).join(", ");
		throw new Error(`${device}: ${booted.length} booted simulators match (${names}). Set simulator to one of these names.`);
	}
	if ("name" in wanted) {
		throw new Error(`${device}: simulator "${wanted.name}" is not booted. Run: xcrun simctl boot "${wanted.name}"`);
	}
	const installed = listSimulators("available", run).filter((simulator) => matches(simulator, wanted));
	const [first] = installed;
	if (first === undefined) {
		throw new Error(`${device}: no ${describeWanted(wanted)} is installed. Create one in Xcode, then boot it.`);
	}
	throw new Error(`${device}: no booted ${describeWanted(wanted)}. Boot one: xcrun simctl boot "${first.name}"`);
};
