import { createRouterClient, os } from "@orpc/server";
import { beforeEach, describe, expect, it } from "vitest";
import { setUpTestTracing } from "./lib/test-tracing";
import { createSpanMiddleware } from "./orpc-middleware";

const { exporter } = setUpTestTracing();

type Context = { membership?: { workspaceId: string }; principal?: { id: string } };

const base = os.$context<Context>().use(createSpanMiddleware());
const router = {
	workspaces: {
		create: base.handler(() => "created"),
		fail: base.handler(() => {
			throw new Error("boom");
		}),
	},
};

beforeEach(() => exporter.reset());

describe("createSpanMiddleware", () => {
	it("names the span after the procedure path and tags the caller and workspace", async () => {
		const client = createRouterClient(router, { context: { membership: { workspaceId: "w1" }, principal: { id: "u1" } } });

		await client.workspaces.create();

		const [span] = exporter.getFinishedSpans();
		expect(span?.name).toBe("workspaces.create");
		expect(span?.attributes).toMatchObject({ "user.id": "u1", "workspace.id": "w1" });
	});

	it("leaves out what the context does not have", async () => {
		await createRouterClient(router, { context: {} }).workspaces.create();

		const [span] = exporter.getFinishedSpans();
		expect(span?.attributes["user.id"]).toBeUndefined();
		expect(span?.attributes["workspace.id"]).toBeUndefined();
	});

	it("marks a failing procedure's span as an error", async () => {
		await expect(createRouterClient(router, { context: {} }).workspaces.fail()).rejects.toThrow();

		const [span] = exporter.getFinishedSpans();
		expect(span?.name).toBe("workspaces.fail");
		expect(span?.status.code).toBe(2);
	});
});
