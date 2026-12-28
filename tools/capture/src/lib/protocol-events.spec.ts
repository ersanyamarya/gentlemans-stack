import { describe, expect, it } from "vitest";
import { parseProtocolLine } from "./protocol.ts";

const RUN = "r1";
const line = (event: Record<string, unknown>): string => `CAPTURE ${JSON.stringify({ run: RUN, ...event })}`;

describe("protocol lines", () => {
	it("ignores output that is not a protocol line, and lines of another run", () => {
		expect(parseProtocolLine("just some log text", RUN)).toEqual({ kind: "ignore" });
		expect(parseProtocolLine(`CAPTURE {"run":"other","type":"shot","job":"s1"}`, RUN)).toEqual({ kind: "ignore" });
	});

	it("reads text before the marker, and rejects JSON that does not parse", () => {
		expect(parseProtocolLine(`[harness] ${line({ job: "s1", type: "shot" })}`, RUN)).toEqual({
			event: { job: "s1", run: RUN, type: "shot" },
			kind: "event",
		});
		expect(parseProtocolLine("CAPTURE {oops", RUN)).toEqual({ kind: "invalid-json", line: "CAPTURE {oops" });
	});

	it("rejects a JSON value that is not a map", () => {
		expect(parseProtocolLine("CAPTURE {}", RUN)).toMatchObject({ kind: "invalid-event", reason: '"run" is required' });
		expect(parseProtocolLine('CAPTURE {"a": 1} trailing', RUN)).toMatchObject({ kind: "invalid-json" });
	});

	it("requires a string run and type", () => {
		expect(parseProtocolLine(`CAPTURE {"type":"shot","job":"s1"}`, RUN)).toEqual({
			kind: "invalid-event",
			reason: '"run" is required',
			type: "shot",
		});
		expect(parseProtocolLine(`CAPTURE {"run":5,"type":"shot","job":"s1"}`, RUN)).toEqual({
			kind: "invalid-event",
			reason: '"run" must be a string, got number',
			type: "shot",
		});
		expect(parseProtocolLine(`CAPTURE {"run":"${RUN}"}`, RUN)).toEqual({
			kind: "invalid-event",
			reason: '"type" is required',
			type: "?",
		});
		expect(parseProtocolLine(`CAPTURE {"run":"${RUN}","type":7}`, RUN)).toEqual({
			kind: "invalid-event",
			reason: '"type" must be a string, got number',
			type: "?",
		});
	});

	it("rejects an event type the protocol does not have", () => {
		expect(parseProtocolLine(line({ type: "explode" }), RUN)).toEqual({
			kind: "invalid-event",
			reason: 'unknown event type "explode"',
			type: "explode",
		});
	});

	it("reads shot, journey-start and journey-end events, and checks their job", () => {
		expect(parseProtocolLine(line({ type: "shot" }), RUN)).toEqual({
			kind: "invalid-event",
			reason: '"job" is required',
			type: "shot",
		});
		expect(parseProtocolLine(line({ job: 3, type: "shot" }), RUN)).toEqual({
			kind: "invalid-event",
			reason: '"job" must be a string, got number',
			type: "shot",
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-start", windowId: 2 }), RUN)).toEqual({
			event: { job: "s1", run: RUN, type: "journey-start", windowId: 2 },
			kind: "event",
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-start" }), RUN)).toEqual({
			event: { job: "s1", run: RUN, type: "journey-start" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-start", windowId: -1 }), RUN)).toMatchObject({
			kind: "invalid-event",
			reason: '"windowId" must be a whole number, got -1',
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-end", frames: 90 }), RUN)).toEqual({
			event: { frames: 90, job: "s1", run: RUN, type: "journey-end" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-end" }), RUN)).toEqual({
			event: { job: "s1", run: RUN, type: "journey-end" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ job: "s1", type: "journey-end", frames: 1.5 }), RUN)).toMatchObject({
			kind: "invalid-event",
			reason: '"frames" must be a whole number of 0 or more, got 1.5',
		});
	});

	it("reads done, and checks its job count", () => {
		expect(parseProtocolLine(line({ jobs: 4, type: "done" }), RUN)).toEqual({
			event: { jobs: 4, run: RUN, type: "done" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ type: "done" }), RUN)).toMatchObject({ reason: '"jobs" is required' });
		expect(parseProtocolLine(line({ jobs: -1, type: "done" }), RUN)).toMatchObject({
			reason: '"jobs" must be a whole number of 0 or more, got -1',
		});
	});

	it("reads an error with its code, message, job and step, and checks each", () => {
		expect(parseProtocolLine(line({ code: "c", job: "s1", message: "m", step: 2, type: "error" }), RUN)).toEqual({
			event: { code: "c", job: "s1", message: "m", run: RUN, step: 2, type: "error" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ code: "c", message: "m", type: "error" }), RUN)).toEqual({
			event: { code: "c", message: "m", run: RUN, type: "error" },
			kind: "event",
		});
		expect(parseProtocolLine(line({ message: "m", type: "error" }), RUN)).toMatchObject({ reason: '"code" is required' });
		expect(parseProtocolLine(line({ code: 1, message: "m", type: "error" }), RUN)).toMatchObject({
			reason: '"code" must be a string, got number',
		});
		expect(parseProtocolLine(line({ code: "c", type: "error" }), RUN)).toMatchObject({ reason: '"message" is required' });
		expect(parseProtocolLine(line({ code: "c", message: 2, type: "error" }), RUN)).toMatchObject({
			reason: '"message" must be a string, got number',
		});
		expect(parseProtocolLine(line({ code: "c", job: 9, message: "m", type: "error" }), RUN)).toMatchObject({
			reason: '"job" must be a string, got number',
		});
		expect(parseProtocolLine(line({ code: "c", message: "m", step: -2, type: "error" }), RUN)).toMatchObject({
			reason: '"step" must be a whole number of -1 or more, got -2',
		});
	});
});
