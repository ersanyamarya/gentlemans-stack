import type { ShotJobPlan } from "../checks.ts";
import type { JourneyJob, PlanJob, ShotJob } from "../protocol.ts";
import { planStep } from "../protocol.ts";
import type { JourneyJobPlan } from "../video/journeys.ts";

/** Light and dark pictures wait this long after `open` before their steps (SPEC 6.2, `settleMs`). */
export const SETTLE_MS = 1000;

/** One plan job per screenshot, in the order the checks expect: the file is `<screen>.png` or `dark/<screen>.png`. */
export const buildPlanJobs = (jobs: readonly ShotJobPlan[], stepTimeoutMs: number): Array<ShotJob & { shot: ShotJobPlan }> =>
	jobs.map((job, index) => ({
		file: `${job.theme === "dark" ? "dark/" : ""}${job.name}.png`,
		id: `s${index + 1}`,
		name: job.name,
		open: job.screen.open,
		settleMs: SETTLE_MS,
		shot: job,
		steps: job.screen.steps.map((step) => planStep(step, stepTimeoutMs)),
		theme: job.theme,
		type: "shot",
		waitMs: job.screen.waitMs,
	}));

/** A journey's first step is its `open`, which runs before the filming starts (SPEC 3.8). */
export const buildJourneyJobs = (
	jobs: readonly JourneyJobPlan[],
	stepTimeoutMs: number
): Array<JourneyJob & { recorded: JourneyJobPlan }> =>
	jobs.map((job, index) => {
		const [first, ...steps] = job.journey.steps;
		return {
			id: `j${index + 1}`,
			name: job.name,
			open: first !== undefined && "open" in first ? first.open : "",
			recorded: job,
			settleMs: SETTLE_MS,
			steps: steps.map((step) => planStep(step, stepTimeoutMs)),
			theme: job.theme,
			type: "journey",
		};
	});

/** Plan order (SPEC 6.2): light screens, light journeys, dark screens, dark journeys, without the checking data. */
export const cleanPlanJobs = (
	shots: Array<ShotJob & { shot: ShotJobPlan }>,
	journeys: Array<JourneyJob & { recorded: JourneyJobPlan }> = []
): PlanJob[] => {
	const jobs: PlanJob[] = [
		...shots.map(({ shot: _shot, ...job }) => job),
		...journeys.map(({ recorded: _recorded, ...job }) => job),
	];
	return ["light", "dark"].flatMap((theme) => jobs.filter((job) => job.theme === theme));
};

/** A failed capture, which ends the run with status 1. */
export const failure = (message: string): Error => Object.assign(new Error(message), { exitCode: 1 });

/** `<device>/<theme>/<name>`, and which step failed, in the words the harness driver uses. */
export const jobFailure = (device: string, job: JourneyJob | ShotJob, step: number | undefined, message: string): Error => {
	const label = `${device}/${job.theme}/${job.name}`;
	if (step === undefined) {
		return failure(`${label}: ${message}`);
	}
	const journey = job.type === "journey";
	if (step === -1) {
		return failure(`${label}${journey ? ", step 1 (open)" : ", open"}: ${message}`);
	}
	const word = Object.keys(job.steps[step] ?? {})[0] ?? "unknown";
	return failure(`${label}, step ${journey ? step + 2 : step + 1} (${word}): ${message}`);
};
