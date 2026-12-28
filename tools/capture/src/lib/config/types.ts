import type { DEMO_METHODS, DEVICE_KINDS, DRIVERS, FORMATS, MODIFIERS, STEP_WORDS, TARGET_KINDS, THEMES } from "./constants.ts";

export type Driver = (typeof DRIVERS)[number];
export type DeviceKind = (typeof DEVICE_KINDS)[number];
export type Theme = (typeof THEMES)[number];
export type StepWord = (typeof STEP_WORDS)[number];
export type TargetKind = (typeof TARGET_KINDS)[number];
export type DemoMethod = (typeof DEMO_METHODS)[number];
export type VideoFormat = (typeof FORMATS)[number];
export type Modifier = (typeof MODIFIERS)[number];

export type Target = ({ id: string } | { label: string } | { text: string }) & { nth?: number };
export type TypeValue = string | { into?: Target; text: string };
export type ScrollValue = { by: number; in?: Target } | { in?: Target; to: Target };
export type WaitForValue = Target & { timeoutMs?: number };
/** An extension page drawn over the web page: a toolbar popup, or with `dock` a side panel. */
export type PopupValue = { dock?: "side"; page: string; size?: [number, number] };

export type Step =
	| { do: string }
	| { open: string }
	| { popup: PopupValue }
	| { press: string }
	| { scroll: ScrollValue }
	| { tap: Target }
	| { type: TypeValue }
	| { wait: number }
	| { waitFor: WaitForValue };

export type DeviceConfig = {
	emulator?: string;
	fontSize?: number;
	kind: DeviceKind;
	posture?: "closed" | "open";
	scale?: number;
	simulator?: string;
	size?: [number, number];
};

export type ServiceConfig = {
	args?: string[];
	command: string;
	cwd: string;
	env: Record<string, null | string>;
	ports: number[];
	ready: { log: string } | { url: string };
	timeoutMs: number;
};

export type DemoConfig = {
	appId?: string;
	defines: Record<string, string>;
	env: Record<string, null | string>;
	method: DemoMethod;
	/** A JavaScript file from the project root, run in the page before each job (playwright only). */
	seed?: string;
	services: ServiceConfig[];
	wipesAppData: boolean;
};

export type HarnessConfig = {
	args?: string[];
	command: string;
	cwd: string;
	steps: StepWord[];
	targets: TargetKind[];
};

export type PlaywrightConfig = {
	/** Required unless `extension` is set. */
	baseUrl?: string;
	/** An unpacked browser extension, a folder from the project root. */
	extension?: string;
	/** URL to file from the project root, served from disk instead of the network. */
	routes: Record<string, string>;
};
export type VscodeConfig = {
	/** VS Code's program; the installed one by default. */
	executable?: string;
	/** The built extension's folder, from the project root. */
	extension: string;
	/** VS Code settings for the temporary profile. */
	settings: Record<string, unknown>;
	/** A command run in the fresh copy of the workspace before every job. */
	setup?: string;
	/** A folder copied for every job; without it the workspace starts empty. */
	workspace?: string;
};
export type MaestroConfig = { appFile: string; build?: string };

export type TimeoutsConfig = {
	overall: number;
	ready: number;
	shot: number;
	startup: number;
	step: number;
};

export type ScreenConfig = {
	devices: string[];
	name: string;
	open: string;
	sameAs: string[];
	sameInThemes: boolean;
	steps: Step[];
	themes: Theme[];
	waitMs: number;
};

export type JourneyOutput = { device: string; profile: string; theme: Theme };

export type JourneyConfig = {
	name: string;
	outputs: JourneyOutput[];
	steps: Step[];
};

export type ProfileConfig = {
	audio?: "none" | "silent";
	extends: string;
	fit?: "contain" | "cover";
	format?: VideoFormat;
	fps?: number;
	height?: number;
	maxMegabytes?: number;
	maxSeconds?: number;
	minSeconds?: number;
	poster?: boolean;
	quality?: number;
	width?: number;
};

export type CaptureConfig = {
	app: string;
	demo: DemoConfig;
	devices: Record<string, DeviceConfig>;
	driver: Driver;
	harness?: HarnessConfig;
	journeys: JourneyConfig[];
	maestro?: MaestroConfig;
	output: string;
	playwright?: PlaywrightConfig;
	vscode?: VscodeConfig;
	profiles: Record<string, ProfileConfig>;
	screens: ScreenConfig[];
	themes: Theme[];
	timeouts: TimeoutsConfig;
	version: 1;
};

export type ConfigProblem = { message: string; path: string };

export type ConfigResult = { config: CaptureConfig | null; problems: ConfigProblem[] };
