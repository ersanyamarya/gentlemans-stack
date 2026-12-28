import type { DeviceKind, Driver, Modifier, ProfileConfig, StepWord, TargetKind } from "./types.ts";

export const DRIVERS = ["flutter", "harness", "playwright", "vhs", "maestro", "vscode"] as const;
export const DEVICE_KINDS = ["ios-simulator", "android-emulator", "mac-window", "offscreen", "browser", "terminal"] as const;
export const THEMES = ["light", "dark"] as const;
/** The steps an app of its own can do, a harness's choices among them. */
export const APP_STEPS = ["open", "tap", "type", "press", "scroll", "wait", "waitFor", "do"] as const;
/** `popup` is for browser extensions. */
export const STEP_WORDS = [...APP_STEPS, "popup"] as const;
export const TARGET_KINDS = ["id", "text", "label"] as const;
export const DEMO_METHODS = ["storage", "backend", "fakes"] as const;
export const FORMATS = ["mp4", "gif"] as const;
export const MODIFIERS = ["cmd", "ctrl", "alt", "shift"] as const;

export const KEY_NAMES = [
	"enter",
	"escape",
	"tab",
	"space",
	"backspace",
	"delete",
	"up",
	"down",
	"left",
	"right",
	"home",
	"end",
	"pageup",
	"pagedown",
	"back",
	"center",
	"menu",
	"play-pause",
	"minus",
	"f1",
	"f2",
	"f3",
	"f4",
	"f5",
	"f6",
	"f7",
	"f8",
	"f9",
	"f10",
	"f11",
	"f12",
] as const;

export const NAME_PATTERN = /^[A-Za-z0-9_-]+$/u;
export const SECRET_PATTERN = /SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE_KEY|API_KEY|CREDENTIAL/iu;
export const URL_PROTOCOLS = new Set(["http:", "https:", "ws:", "wss:"]);
export const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "10.0.2.2"]);

export const TOP_KEYS = [
	"version",
	"app",
	"driver",
	"output",
	"harness",
	"playwright",
	"maestro",
	"vscode",
	"timeouts",
	"demo",
	"devices",
	"themes",
	"screens",
	"journeys",
	"profiles",
];
export const DEVICE_KEYS = ["kind", "size", "scale", "simulator", "posture", "emulator", "fontSize"];
export const SERVICE_KEYS = ["command", "args", "cwd", "env", "ready", "ports", "timeoutMs"];
export const DEMO_KEYS = ["method", "appId", "defines", "env", "seed", "services", "wipesAppData"];
export const SCREEN_KEYS = ["name", "open", "steps", "waitMs", "devices", "themes", "sameAs", "sameInThemes"];
export const JOURNEY_KEYS = ["name", "steps", "outputs"];
export const OUTPUT_KEYS = ["profile", "device", "theme"];
export const PROFILE_KEYS = [
	"extends",
	"format",
	"width",
	"height",
	"fit",
	"fps",
	"minSeconds",
	"maxSeconds",
	"quality",
	"audio",
	"poster",
	"maxMegabytes",
];
export const TIMEOUT_KEYS = ["startup", "ready", "step", "shot", "overall"];
export const TARGET_KEYS = ["id", "text", "label", "nth"];
export const WAIT_TARGET_KEYS = ["id", "text", "label", "nth", "timeoutMs"];

/** SPEC 3.9: the presets. `app-store-*` presets constrain the profiles that extend them. */
export const BUILT_IN_PROFILES: Readonly<Record<string, Omit<ProfileConfig, "extends"> & { extends?: string }>> = {
	"app-store-iphone": {
		audio: "silent",
		fit: "cover",
		format: "mp4",
		fps: 30,
		height: 1920,
		maxMegabytes: 500,
		maxSeconds: 30,
		minSeconds: 15,
		poster: false,
		quality: 18,
		width: 886,
	},
	"app-store-mac": {
		audio: "silent",
		fit: "cover",
		format: "mp4",
		fps: 30,
		height: 1080,
		maxMegabytes: 500,
		maxSeconds: 30,
		minSeconds: 15,
		poster: false,
		quality: 18,
		width: 1920,
	},
	gif: {
		audio: "none",
		format: "gif",
		fps: 10,
		maxMegabytes: 20,
		maxSeconds: 15,
		minSeconds: 0,
		poster: false,
		width: 480,
	},
	"web-clip": {
		audio: "none",
		fit: "cover",
		format: "mp4",
		fps: 30,
		maxMegabytes: 50,
		maxSeconds: 60,
		minSeconds: 0,
		poster: true,
		quality: 23,
		width: 720,
	},
};

export const DRIVER_STEPS: Record<Driver, readonly StepWord[]> = {
	flutter: APP_STEPS,
	harness: APP_STEPS,
	maestro: ["open", "tap", "type", "press", "scroll", "wait", "waitFor"],
	playwright: ["open", "tap", "type", "press", "scroll", "wait", "waitFor", "popup"],
	vscode: ["open", "tap", "type", "press", "scroll", "wait", "waitFor"],
	vhs: ["open", "type", "press", "wait", "waitFor"],
};

export const DRIVER_TARGETS: Record<Driver, readonly TargetKind[]> = {
	flutter: TARGET_KINDS,
	harness: TARGET_KINDS,
	maestro: TARGET_KINDS,
	playwright: TARGET_KINDS,
	vscode: TARGET_KINDS,
	vhs: [],
};

export const DRIVER_KINDS: Record<Driver, readonly DeviceKind[]> = {
	flutter: ["ios-simulator", "mac-window", "android-emulator"],
	harness: ["offscreen", "mac-window"],
	maestro: ["ios-simulator", "android-emulator"],
	playwright: ["browser"],
	vscode: ["browser"],
	vhs: ["terminal"],
};

export const DRIVER_MODIFIERS: Record<Driver, readonly Modifier[]> = {
	flutter: MODIFIERS,
	harness: MODIFIERS,
	maestro: [],
	playwright: MODIFIERS,
	vscode: MODIFIERS,
	vhs: ["ctrl", "alt", "shift"],
};

export const DRIVER_UNSUPPORTED_KEYS: Record<Driver, readonly string[]> = {
	flutter: ["center", "menu", "play-pause"],
	harness: [],
	maestro: [],
	playwright: ["back", "center", "menu", "play-pause"],
	vscode: ["back", "center", "menu", "play-pause"],
	vhs: [
		"back",
		"center",
		"menu",
		"play-pause",
		"home",
		"end",
		"f1",
		"f2",
		"f3",
		"f4",
		"f5",
		"f6",
		"f7",
		"f8",
		"f9",
		"f10",
		"f11",
		"f12",
	],
};

/** The only keys Maestro can press (SPEC 5.1). */
export const MAESTRO_IOS_KEYS = ["enter", "backspace"];
export const MAESTRO_ANDROID_KEYS = [
	...MAESTRO_IOS_KEYS,
	"tab",
	"back",
	"up",
	"down",
	"left",
	"right",
	"center",
	"menu",
	"play-pause",
];
