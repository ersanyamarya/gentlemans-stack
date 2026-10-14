import { execFileSync } from "node:child_process";

const IPHONE = /iPhone/;

export type Simulator = { readonly name: string; readonly udid: string };

/** Booted iPhone simulators, as reported by `xcrun simctl`. */
export const bootedIphones = (): Simulator[] => {
	const out = execFileSync("xcrun", ["simctl", "list", "devices", "booted", "-j"], { encoding: "utf8" });
	const groups = JSON.parse(out).devices as Record<string, Simulator[]>;
	return Object.values(groups)
		.flat()
		.filter((device) => IPHONE.test(device.name));
};

export const simctl = (args: readonly string[]): void => {
	execFileSync("xcrun", ["simctl", ...args], { stdio: "inherit" });
};
