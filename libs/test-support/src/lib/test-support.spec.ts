import { createRouterClient, os } from "@orpc/server";
import { describe, expect, it } from "vitest";
import {
	createDependencyDouble,
	createPassThroughMiddleware,
	createRequestContext,
	createRequestLoggerDouble,
	generateObjectId,
} from "./test-support.js";

const objectIdPattern = /^[0-9a-f]{24}$/u;

describe("test-support", () => {
	it("creates fresh typed mocks for selected dependency methods", () => {
		type Dependency = {
			find: (id: string) => Promise<string>;
			update: (id: string) => Promise<boolean>;
		};

		const first = createDependencyDouble<Dependency>(["find", "update"]);
		const second = createDependencyDouble<Dependency>(["find", "update"]);

		expect(Object.keys(first)).toEqual(["find", "update"]);
		expect(first.find).not.toBe(second.find);
	});

	it("creates independent request logger spies", () => {
		const first = createRequestLoggerDouble();
		const second = createRequestLoggerDouble();

		first.appendStep("test.step");

		expect(first.appendStep).toHaveBeenCalledWith("test.step");
		expect(second.appendStep).not.toHaveBeenCalled();
	});

	it("creates a complete request context with type-safe id/roles defaults", () => {
		const context = createRequestContext();

		expect(context).toMatchObject({
			headers: {},
			roles: [],
		});
		expect(context.id).toMatch(objectIdPattern);
	});

	it("creates serialized MongoDB ObjectId fixtures", () => {
		expect(generateObjectId()).toMatch(objectIdPattern);
	});

	it("preserves explicit request context overrides", () => {
		const context = createRequestContext({
			roles: ["admin"],
		});

		expect(context).toMatchObject({
			roles: ["admin"],
		});
	});

	it("passes oRPC context through unchanged", async () => {
		type Context = { requestId: string };
		const middleware = createPassThroughMiddleware<Context>();
		const contextBuilder = os.$context<Context>();
		const procedure = contextBuilder.use(middleware).handler(({ context }) => context.requestId);
		const client = createRouterClient(procedure, { context: { requestId: "request-1" } });

		const result = await client();

		expect(result).toBe("request-1");
	});
});
