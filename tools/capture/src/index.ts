export { checkAvailable } from "./lib/availability.ts";
export {
	type CaptureIndex,
	type CheckCapturesOptions,
	type CheckCapturesResult,
	type CheckShot,
	checkCaptures,
	planShotJobs,
	readIndex,
	type ScreenRule,
	type ScreenshotRecord,
	type ShotJobPlan,
	type VideoRecord,
} from "./lib/checks.ts";
export {
	BUILT_IN_PROFILES,
	type CaptureConfig,
	type ConfigProblem,
	type ConfigResult,
	checkOutputSafety,
	type DemoConfig,
	type DeviceConfig,
	type Driver,
	formatProblems,
	type HarnessConfig,
	type JourneyConfig,
	type JourneyOutput,
	loadConfig,
	type MaestroConfig,
	type PlaywrightConfig,
	type ProfileConfig,
	type ScreenConfig,
	type ServiceConfig,
	type Step,
	type Target,
	type TimeoutsConfig,
	validateConfig,
} from "./lib/config/index.ts";
export {
	abortError,
	type EnvLayer,
	mergeEnv,
	portIsFree,
	type RunningServices,
	type StartDemoServicesOptions,
	servicePorts,
	startDemoServices,
	urlAnswers,
} from "./lib/demo-services.ts";
export { captureWindow, resizeWindow, windowId } from "./lib/devices/mac-window.ts";
export { type ProgramResult, type ProgramRunner, runProgram } from "./lib/devices/program.ts";
export {
	findBootedSimulator,
	listSimulators,
	type Simulator,
	type SimulatorFamily,
	type SimulatorWanted,
} from "./lib/devices/simulator.ts";
export { findCaptureFiles, findProjectRoot, type ResolvedCaptureFile, resolveCaptureFile } from "./lib/project.ts";
export {
	type CapturePlan,
	type JourneyJob,
	type PlanJob,
	type PlanStep,
	PROTOCOL_VERSION,
	type ProtocolEvent,
	type ProtocolLine,
	parseProtocolLine,
	planStep,
	type ShotJob,
	writePlan,
} from "./lib/protocol.ts";
export { type CaptureResult, type RunCaptureOptions, runCapture } from "./lib/run-capture.ts";
export {
	type CommandExit,
	type CommandRunner,
	describeExit,
	killAll,
	type RunCommandOptions,
	type RunningCommand,
	runCommand,
	type Stream,
	startCommand,
} from "./lib/run-command.ts";
export { TOOL_VERSION } from "./lib/version.ts";
