import { expect, it } from "vitest";
import { initWebObservability } from "./web";

it("does nothing outside a browser, even with a Collector URL", () => {
	expect(typeof window).toBe("undefined");
	expect(initWebObservability({ apiOrigins: [], collectorUrl: "http://localhost:4318", serviceName: "todo-ui" })).toBeUndefined();
});
