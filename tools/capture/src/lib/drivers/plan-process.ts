import type { CaptureConfig } from "../config/index.ts";
import { abortError } from "../demo-services.ts";
import type { CapturePlan, JourneyJob, PlanJob, PlanStep, ProtocolEvent, ShotJob } from "../protocol.ts";
import { parseProtocolLine } from "../protocol.ts";
import type { RunningCommand, Stream } from "../run-command.ts";
import { describeExit } from "../run-command.ts";

export type PlanProcessOptions = {
	config: CaptureConfig;
	device: string;
	/** Called for each `shot` event, before the next job. A host grab runs here; its failure stops the device. */
	onShot?: (job: ShotJob) => Promise<void>;
	/** The host's recorder: started at `journey-start`, ended at `journey-end`. A failure of either stops the device. */
	film?: { end: (job: JourneyJob) => Promise<void>; start: (job: JourneyJob) => void };
	log?: (line: string, stream: Stream) => void;
	onCleanupProblem?: (message: string) => void;
	/**
	 * A line that means the test framework failed (Flutter's exception banner). Unless a protocol error comes first, the
	 * run fails with `message` 2000 ms later, because a failed test leaves `flutter drive` waiting (SPEC 6.5).
	 */
	exceptionMarker?: { message: string; text: string };
	plan: CapturePlan;
	run: string;
	signal?: AbortSignal;
	/** Starts the process. The driver passes the line handler to the command it starts. */
	start: (onLine: (line: string, stream: Stream) => void) => RunningCommand;
};

export type PlanProcessResult = {
	/** The frame count each journey that filmed itself reported, by job ID. */
	frames: Map<string, number>;
	/** When each shot's picture was taken, by job ID. */
	takenAt: Map<string, string>;
};

const FAILURE_GRACE_MS = 2000;
const STARTUP_GRACE_MS = 5000;
const EXIT_AFTER_DONE_MS = 60_000;
/** SPEC 6.6: how long a stopped process gets before SIGKILL. */
export const STOP_GRACE_MS = 5000;
const STOP_EXTRA_MS = 2000;
export const JOURNEY_FPS = 30;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const stepWord = (step: PlanStep): string => Object.keys(step)[0] ?? "step";

/** How long a step can take, in ms, per the timing rules of SPEC 6.5. */
const stepCost = (step: PlanStep, journey: boolean, stepTimeoutMs: number): number => {
	if ("wait" in step) {
		return step.wait;
	}
	if ("waitFor" in step) {
		return step.waitFor.timeoutMs;
	}
	if ("type" in step && journey) {
		return stepTimeoutMs + 60 * [...step.type.text].length;
	}
	return stepTimeoutMs;
};

const stepsCost = (steps: readonly PlanStep[], journey: boolean, stepTimeoutMs: number): number =>
	steps.reduce((total, step) => total + stepCost(step, journey, stepTimeoutMs), 0);

/** SPEC 6.4: the frame count of a journey: its length in seconds times 30, rounded. */
const journeyFrames = (steps: readonly PlanStep[]): number => {
	// The video starts after the first open and ends when the last step ends.
	let ms = 0;
	for (const step of steps) {
		if ("scroll" in step) {
			ms += 500;
		} else if ("type" in step) {
			ms += 60 * [...step.type.text].length;
		} else if ("wait" in step) {
			ms += step.wait;
		} else if ("waitFor" in step) {
			ms += step.waitFor.timeoutMs;
		}
	}
	return Math.round((ms / 1000) * JOURNEY_FPS);
};

/**
 * Runs one process that answers with `CAPTURE` events for one device, and checks that the events arrive in plan order
 * within the time limits of SPEC 6.5. Both the harness driver and the Flutter driver use it.
 */
export const runPlanProcess = async (options: PlanProcessOptions): Promise<PlanProcessResult> => {
	const { config, device, plan } = options;
	const stepTimeoutMs = config.timeouts.step;
	if (options.signal?.aborted === true) {
		throw abortError();
	}

	let settled = false;
	let expectedIndex = 0;
	let awaitingDone = false;
	let journeyStarted = false;
	let gotDone = false;
	let anyEvent = false;
	let eventTimer: NodeJS.Timeout | undefined;
	let overallTimer: NodeJS.Timeout | undefined;
	let exitTimer: NodeJS.Timeout | undefined;
	let exceptionTimer: NodeJS.Timeout | undefined;
	const takenAt = new Map<string, string>();
	const frames = new Map<string, number>();
	/** Host grabs still running; the device is finished only after they are all written. */
	const grabs: Promise<void>[] = [];

	let resolveResult: (value: PlanProcessResult) => void = () => undefined;
	let rejectResult: (error: Error) => void = () => undefined;
	const result = new Promise<PlanProcessResult>((resolve, reject) => {
		resolveResult = resolve;
		rejectResult = reject;
	});

	const clearTimers = (): void => {
		for (const timer of [eventTimer, overallTimer, exitTimer, exceptionTimer]) {
			if (timer !== undefined) {
				clearTimeout(timer);
			}
		}
		eventTimer = undefined;
		overallTimer = undefined;
		exitTimer = undefined;
		exceptionTimer = undefined;
	};

	let running: RunningCommand;

	const fail = (error: Error): void => {
		if (settled) {
			return;
		}
		settled = true;
		clearTimers();
		rejectResult(error);
	};

	const failMessage = (message: string): void => {
		fail(new Error(message));
	};

	// What the harness printed last, for an exit that nothing else explains.
	const lastLines: string[] = [];
	const said = (): string => lastLines.map((line) => `\n  ${line}`).join("");

	const jobName = (jobId: string): string => {
		const job = plan.jobs.find((candidate) => candidate.id === jobId);
		return job?.name ?? jobId;
	};

	const expectedEventType = (job: PlanJob): "journey-end" | "journey-start" | "shot" => {
		if (job.type === "shot") {
			return "shot";
		}
		return journeyStarted ? "journey-end" : "journey-start";
	};

	const armEventTimer = (ms: number, timeoutMessage: string): void => {
		if (eventTimer !== undefined) {
			clearTimeout(eventTimer);
		}
		eventTimer = setTimeout(() => failMessage(timeoutMessage), ms);
	};

	const firstEventAllowance = (job: PlanJob, carryMs: number, first: boolean): number => {
		const base = STARTUP_GRACE_MS + stepTimeoutMs + job.settleMs + (first ? config.timeouts.startup : 0) + carryMs;
		if (job.type === "shot") {
			return base + stepsCost(job.steps, false, stepTimeoutMs) + job.waitMs + config.timeouts.shot;
		}
		return base;
	};

	const armForJob = (job: PlanJob, carryMs: number, first: boolean): void => {
		const type = expectedEventType(job);
		const allowed =
			type === "journey-end"
				? STARTUP_GRACE_MS +
					plan.film.leadMs +
					stepsCost(job.steps, true, stepTimeoutMs) +
					(job.type === "journey" && job.framesDir !== undefined ? journeyFrames(job.steps) * 1000 : 0)
				: firstEventAllowance(job, carryMs, first);
		const label = `${device}/${job.theme}/${job.name}`;
		if (!anyEvent && first) {
			armEventTimer(allowed, `${device}: the harness did not start its first job within ${allowed} ms`);
		} else {
			armEventTimer(allowed, `${label}: no answer from the harness within ${allowed} ms`);
		}
	};

	let carryAfterLast = plan.holdMs;

	const advanceJob = (): void => {
		const finished = plan.jobs[expectedIndex];
		carryAfterLast = finished?.type === "journey" && finished.framesDir === undefined ? plan.film.tailMs : plan.holdMs;
		expectedIndex += 1;
		journeyStarted = false;
		const next = plan.jobs[expectedIndex];
		if (next === undefined) {
			awaitingDone = true;
			const allowed = STARTUP_GRACE_MS + carryAfterLast;
			armEventTimer(allowed, `${device}: no answer from the harness within ${allowed} ms`);
			return;
		}
		armForJob(next, carryAfterLast, false);
	};

	const errorEventMessage = (event: Extract<ProtocolEvent, { type: "error" }>): string => {
		const job = event.job === undefined ? undefined : plan.jobs.find((candidate) => candidate.id === event.job);
		if (job === undefined) {
			return `${device}: ${event.message}`;
		}
		const label = `${device}/${job.theme}/${job.name}`;
		if (event.step === undefined) {
			return `${label}: ${event.message}`;
		}
		const journey = job.type === "journey";
		if (event.step === -1) {
			return journey ? `${label}, step 1 (open): ${event.message}` : `${label}, open: ${event.message}`;
		}
		const step = job.steps[event.step];
		const word = step === undefined ? "unknown" : stepWord(step);
		const number = journey ? event.step + 2 : event.step + 1;
		return `${label}, step ${number} (${word}): ${event.message}`;
	};

	const gotEventText = (event: ProtocolEvent): string => {
		if (event.type === "done" || event.type === "error") {
			return event.type;
		}
		return `${event.type} for ${jobName(event.job)}`;
	};

	const takeShot = (job: ShotJob): void => {
		const { onShot } = options;
		if (onShot === undefined) {
			return;
		}
		const grab = onShot(job).catch((error: unknown) => {
			failMessage(error instanceof Error ? error.message : String(error));
		});
		grabs.push(grab);
	};

	// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the event order is one state machine (SPEC 6.4); splitting it would hide the order rules
	const handleEvent = (event: ProtocolEvent): void => {
		if (settled) {
			return;
		}
		anyEvent = true;
		if (event.type === "error") {
			failMessage(errorEventMessage(event));
			return;
		}
		if (event.type === "done") {
			if (!awaitingDone) {
				const expectedJob = plan.jobs[expectedIndex];
				failMessage(
					`${device}: expected ${expectedJob === undefined ? "a job" : `${expectedEventType(expectedJob)} for ${expectedJob.name}`}, got ${gotEventText(event)}`
				);
				return;
			}
			if (event.jobs !== plan.jobs.length) {
				failMessage(`${device}: expected done for ${plan.jobs.length} jobs, got done for ${event.jobs} jobs`);
				return;
			}
			gotDone = true;
			if (eventTimer !== undefined) {
				clearTimeout(eventTimer);
				eventTimer = undefined;
			}
			exitTimer = setTimeout(() => {
				failMessage(`${device}: the harness did not exit within ${EXIT_AFTER_DONE_MS} ms after "done"`);
			}, EXIT_AFTER_DONE_MS);
			return;
		}
		if (awaitingDone) {
			failMessage(`${device}: expected done for all jobs, got ${gotEventText(event)}`);
			return;
		}
		const expectedJob = plan.jobs[expectedIndex];
		if (expectedJob === undefined) {
			failMessage(`${device}: got ${gotEventText(event)} after the last job`);
			return;
		}
		const expectedType = expectedEventType(expectedJob);
		if (event.type !== expectedType || event.job !== expectedJob.id) {
			failMessage(`${device}: expected ${expectedType} for ${expectedJob.name}, got ${gotEventText(event)}`);
			return;
		}
		if (eventTimer !== undefined) {
			clearTimeout(eventTimer);
			eventTimer = undefined;
		}
		if (event.type === "shot") {
			takenAt.set(expectedJob.id, new Date().toISOString());
			if (expectedJob.type === "shot") {
				takeShot(expectedJob);
			}
			advanceJob();
		} else if (event.type === "journey-start") {
			journeyStarted = true;
			if (expectedJob.type === "journey") {
				try {
					options.film?.start(expectedJob);
				} catch (error) {
					failMessage(error instanceof Error ? error.message : String(error));
					return;
				}
			}
			armForJob(expectedJob, 0, false);
		} else {
			// A `waitFor` ends when its target shows, so only the harness knows how long a journey with one is.
			const fixedLength =
				expectedJob.type === "journey" &&
				expectedJob.framesDir !== undefined &&
				!expectedJob.steps.some((step) => "waitFor" in step);
			const expectedFrames = fixedLength ? journeyFrames(expectedJob.steps) : undefined;
			if (expectedFrames !== undefined && event.frames !== undefined && event.frames !== expectedFrames) {
				failMessage(`${device}: expected journey-end for ${expectedJob.name} with ${expectedFrames} frames, got ${event.frames}`);
				return;
			}
			if (event.frames !== undefined) {
				frames.set(expectedJob.id, event.frames);
			}
			if (expectedJob.type === "journey" && options.film !== undefined) {
				grabs.push(
					options.film.end(expectedJob).catch((error: unknown) => {
						failMessage(error instanceof Error ? error.message : String(error));
					})
				);
			}
			advanceJob();
		}
	};

	running = options.start((line, stream) => {
		if (settled) {
			return;
		}
		const marker = options.exceptionMarker;
		if (marker !== undefined && exceptionTimer === undefined && line.includes(marker.text)) {
			exceptionTimer = setTimeout(() => failMessage(marker.message), FAILURE_GRACE_MS);
		}
		const parsed = parseProtocolLine(line, options.run);
		if (parsed.kind === "ignore") {
			lastLines.push(line);
			if (lastLines.length > 25) {
				lastLines.shift();
			}
			options.log?.(line, stream);
			return;
		}
		if (parsed.kind === "invalid-json") {
			failMessage(`${device}: the harness sent a line that is not valid JSON: ${parsed.line.slice(0, 200)}`);
			return;
		}
		if (parsed.kind === "invalid-event") {
			failMessage(`${device}: the harness sent an invalid "${parsed.type}" event: ${parsed.reason}`);
			return;
		}
		handleEvent(parsed.event);
	});

	overallTimer = setTimeout(() => {
		failMessage(`${device}: not finished within ${config.timeouts.overall} ms (timeouts.overall)`);
	}, config.timeouts.overall);

	const [firstJob] = plan.jobs;
	if (firstJob === undefined) {
		// A plan with no jobs is never built by the CLI, but handle it as an immediate done wait.
		awaitingDone = true;
		armEventTimer(STARTUP_GRACE_MS, `${device}: no answer from the harness within ${STARTUP_GRACE_MS} ms`);
	} else {
		armForJob(firstJob, 0, true);
	}

	const onAbort = (): void => {
		fail(abortError());
	};
	options.signal?.addEventListener("abort", onAbort, { once: true });

	void running.done.then(async (exit) => {
		if (options.signal !== undefined) {
			options.signal.removeEventListener("abort", onAbort);
		}
		if (settled) {
			return;
		}
		if (exit.spawnError !== undefined) {
			failMessage(`${device}: could not start the harness: ${exit.spawnError.message}`);
			return;
		}
		if (!gotDone) {
			failMessage(`${device}: the harness ended without "done" (${describeExit(exit)})${said()}`);
			return;
		}
		if (exit.code !== 0) {
			failMessage(
				exit.code === null
					? `${device}: the harness reported done but exited with signal ${exit.signal ?? "unknown"}${said()}`
					: `${device}: the harness reported done but exited with code ${exit.code}${said()}`
			);
			return;
		}
		await Promise.all(grabs);
		if (settled) {
			return;
		}
		settled = true;
		clearTimers();
		resolveResult({ frames, takenAt });
	});

	try {
		return await result;
	} catch (error) {
		// SPEC 6.6: SIGTERM to the group; the command escalates to SIGKILL after STOP_GRACE_MS. If it still runs
		// STOP_EXTRA_MS later, say so; the first error is still the one thrown.
		running.stop();
		const exited = await Promise.race([running.done.then(() => true), sleep(STOP_GRACE_MS + STOP_EXTRA_MS).then(() => false)]);
		if (!exited) {
			options.onCleanupProblem?.(`Could not stop process ${running.child.pid}; stop it by hand.`);
		}
		throw error;
	}
};
