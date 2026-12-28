import type { ShotJobPlan } from "../checks.ts";
import type { PlanJob, ShotJob } from "../protocol.ts";
import { planStep } from "../protocol.ts";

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

/** The jobs as they go into the plan file: the checking data stays out of it. */
export const cleanPlanJobs = (jobs: Array<ShotJob & { shot: ShotJobPlan }>): PlanJob[] =>
	jobs.map(({ shot: _shot, ...job }) => job);
