import { describe, expect, it } from "vitest";
import { numberTransformSchema } from "./configuration-schemas";

describe("numberTransformSchema", () => {
	it("coerces numeric strings", () => {
		expect(numberTransformSchema.parse("3000")).toBe(3000);
	});

	it("rejects non-numeric strings with the stable message", () => {
		const result = numberTransformSchema.safeParse("invalid");

		expect(result.error?.issues[0]?.message).toBe("Invalid number");
	});
});
