import { describe, expect, it } from "vitest";
import type { ProgramResult, ProgramRunner } from "./program.ts";
import { familyOf, findBootedSimulator, listSimulators } from "./simulator.ts";

const ok = (stdout: string): ProgramResult => ({ status: 0, stderr: "", stdout });

type Fleet = {
	available?: Record<string, { name: string; udid: string }[]>;
	booted?: Record<string, { name: string; udid: string }[]>;
};

/** A fake `xcrun simctl list devices <which> -j` answering from one fleet of simulators. */
const simctl =
	(fleet: Fleet): ProgramRunner =>
	(command, args) => {
		if (command !== "xcrun") {
			throw new Error(`expected xcrun, got ${command}`);
		}
		const which = args[3] === "booted" ? "booted" : "available";
		const devices = which === "booted" ? (fleet.booted ?? {}) : (fleet.available ?? {});
		return ok(JSON.stringify({ devices }));
	};

const iosRuntime = (devices: { name: string; udid: string }[]) => ({ "com.apple.CoreSimulator.SimRuntime.iOS-27-0": devices });

const installed = iosRuntime([
	{ name: "iPhone 16 Plus", udid: "U-16" },
	{ name: "iPhone Duo", udid: "U-DUO" },
	{ name: "iPad Pro 13-inch", udid: "U-PAD" },
	{ name: "Apple Watch Ultra", udid: "U-WATCH" },
]);

describe("familyOf", () => {
	it("sorts simulator names into iPhone, iPad and Duo", () => {
		expect(familyOf("iPhone 16 Plus")).toBe("iphone");
		expect(familyOf("iPad Pro 13-inch")).toBe("ipad");
		expect(familyOf("iPhone Duo")).toBe("duo");
	});
});

describe("listSimulators", () => {
	it("keeps only phones and tablets, with their family", () => {
		const list = listSimulators("available", simctl({ available: installed }));
		expect(list.map((simulator) => [simulator.family, simulator.name])).toEqual([
			["iphone", "iPhone 16 Plus"],
			["duo", "iPhone Duo"],
			["ipad", "iPad Pro 13-inch"],
		]);
	});

	it("names the missing Xcode when xcrun cannot start", () => {
		const run: ProgramRunner = () => ({ error: "spawn xcrun ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => listSimulators("booted", run)).toThrow("xcrun is not installed. Install Xcode");
	});

	it("reports simctl's own error when it exits with a failure", () => {
		const run: ProgramRunner = () => ({ status: 1, stderr: "simctl broke", stdout: "" });
		expect(() => listSimulators("booted", run)).toThrow("simctl broke");
		const silent: ProgramRunner = () => ({ status: 1, stderr: "", stdout: "" });
		expect(() => listSimulators("booted", silent)).toThrow("Xcode must be installed");
	});
});

describe("findBootedSimulator", () => {
	it("returns the one booted simulator of the family", () => {
		const simulator = findBootedSimulator("iphone", { family: "iphone" }, simctl({ booted: installed }));
		expect(simulator).toEqual({ family: "iphone", name: "iPhone 16 Plus", udid: "U-16" });
	});

	it("names the boot command with the first installed simulator when none of the family is booted", () => {
		expect(() => findBootedSimulator("duo-closed", { family: "duo" }, simctl({ available: installed, booted: {} }))).toThrow(
			'duo-closed: no booted iPhone Duo simulator. Boot one: xcrun simctl boot "iPhone Duo"'
		);
	});

	it("says so when no simulator of the family is installed at all", () => {
		expect(() => findBootedSimulator("ipad", { family: "ipad" }, simctl({ available: {}, booted: {} }))).toThrow(
			"ipad: no iPad simulator is installed. Create one in Xcode, then boot it."
		);
	});

	it("stops when several booted simulators match, and lists them", () => {
		const twoPhones = iosRuntime([
			{ name: "iPhone 16 Plus", udid: "A" },
			{ name: "iPhone 18 Pro", udid: "B" },
		]);
		expect(() => findBootedSimulator("iphone", { family: "iphone" }, simctl({ booted: twoPhones }))).toThrow(
			"iphone: 2 booted simulators match (iPhone 16 Plus, iPhone 18 Pro). Set simulator to one of these names."
		);
	});

	it("finds a simulator by its exact name, and names the boot command when it is not booted", () => {
		const simulator = findBootedSimulator(
			"phone",
			{ name: "iPhone 18 Pro" },
			simctl({ booted: iosRuntime([{ name: "iPhone 18 Pro", udid: "P" }]) })
		);
		expect(simulator.udid).toBe("P");
		expect(() => findBootedSimulator("phone", { name: "iPhone 18 Pro" }, simctl({ booted: {} }))).toThrow(
			'phone: simulator "iPhone 18 Pro" is not booted. Run: xcrun simctl boot "iPhone 18 Pro"'
		);
	});
});
