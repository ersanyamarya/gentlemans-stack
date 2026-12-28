import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CapturePlan } from "./protocol.ts";
import { parseProtocolLine, planStep, writePlan } from "./protocol.ts";

const RUN = "k3v9x2ma";

describe("protocol", () => {
	it("reads a CAPTURE event anywhere in a line", () => {
		const parsed = parseProtocolLine('flutter: I/flutter: CAPTURE {"run":"k3v9x2ma","type":"shot","job":"s1"}', RUN);
		expect(parsed).toEqual({ event: { job: "s1", run: RUN, type: "shot" }, kind: "event" });
	});

	it("ignores ordinary log lines and other runs", () => {
		expect(parseProtocolLine("starting app", RUN)).toEqual({ kind: "ignore" });
		expect(parseProtocolLine('CAPTURE {"run":"other123","type":"done","jobs":1}', RUN)).toEqual({ kind: "ignore" });
	});

	it("reads an error event with step and code", () => {
		const parsed = parseProtocolLine(
			'CAPTURE {"run":"k3v9x2ma","type":"error","job":"s1","step":0,"code":"target-not-found","message":"no element"}',
			RUN
		);
		expect(parsed).toEqual({
			event: {
				code: "target-not-found",
				job: "s1",
				message: "no element",
				run: RUN,
				step: 0,
				type: "error",
			},
			kind: "event",
		});
	});

	it("reports a line that is not valid JSON", () => {
		const line = 'CAPTURE {"run":"k3v9x2ma","type":"shot"';
		expect(parseProtocolLine(line, RUN)).toEqual({ kind: "invalid-json", line });
	});

	it("reports missing or bad fields", () => {
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"shot"}', RUN)).toEqual({
			kind: "invalid-event",
			reason: '"job" is required',
			type: "shot",
		});
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"done","jobs":"two"}', RUN)).toEqual({
			kind: "invalid-event",
			reason: '"jobs" must be a whole number of 0 or more, got two',
			type: "done",
		});
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"nope"}', RUN)).toEqual({
			kind: "invalid-event",
			reason: 'unknown event type "nope"',
			type: "nope",
		});
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"error","code":"exception"}', RUN)).toEqual({
			kind: "invalid-event",
			reason: '"message" is required',
			type: "error",
		});
	});

	it("reads journey and done events", () => {
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"journey-end","job":"j1","frames":45}', RUN)).toEqual({
			event: { frames: 45, job: "j1", run: RUN, type: "journey-end" },
			kind: "event",
		});
		expect(parseProtocolLine('CAPTURE {"run":"k3v9x2ma","type":"done","jobs":2}', RUN)).toEqual({
			event: { jobs: 2, run: RUN, type: "done" },
			kind: "event",
		});
	});

	it("writes the plan with mode 0600", () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-protocol-"));
		const file = path.join(dir, "plan.json");
		const plan = { protocol: 1, run: RUN } as CapturePlan;
		writePlan(plan, file);
		expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(plan);
		expect(fs.statSync(file).mode % 0o1000).toBe(0o600);
		fs.rmSync(dir, { force: true, recursive: true });
	});

	it("normalizes type and waitFor steps", () => {
		expect(planStep({ type: "hello" }, 10_000)).toEqual({ type: { text: "hello" } });
		expect(planStep({ type: { into: { id: "name" }, text: "hi" } }, 10_000)).toEqual({
			type: { into: { id: "name" }, text: "hi" },
		});
		expect(planStep({ waitFor: { id: "home" } }, 10_000)).toEqual({ waitFor: { id: "home", timeoutMs: 10_000 } });
	});
});
