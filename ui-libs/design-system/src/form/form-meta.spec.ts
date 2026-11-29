import { describe, expect, it } from "vitest";
import { z } from "zod";
import { readFormMeta, ui } from "./form-meta";

const label = () => "Label";

// design-system does not depend on the model packages, so a local stand-in plays the shared model schema.
const nameRule = z.string().trim().min(1).max(100);

describe("ui helpers", () => {
	it("each helper sets its widget and keeps the meta", () => {
		expect(readFormMeta(ui.text(z.string(), { autoComplete: "name", label })).widget).toBe("text");
		expect(readFormMeta(ui.password(z.string(), { label })).widget).toBe("password");
		expect(readFormMeta(ui.textarea(z.string(), { counter: true, label })).widget).toBe("textarea");
		expect(readFormMeta(ui.number(z.number(), { label, step: 5 }))).toMatchObject({ step: 5, widget: "number" });
		expect(readFormMeta(ui.select(z.enum(["a", "b"]), { label })).widget).toBe("select");
		expect(readFormMeta(ui.switch(z.boolean(), { label })).widget).toBe("switch");
		expect(readFormMeta(ui.date(z.date(), { label })).widget).toBe("date");
		expect(readFormMeta(ui.datetime(z.date(), { label })).widget).toBe("datetime");
		expect(readFormMeta(ui.tags(z.array(z.string()), { label, suggestions: ["a"] })).suggestions).toEqual(["a"]);
		expect(readFormMeta(ui.multiSelect(z.array(z.enum(["a"])), { label })).widget).toBe("multiSelect");
		expect(readFormMeta(ui.array(z.array(z.object({})), { label })).widget).toBe("array");
		expect(readFormMeta(ui.group(z.object({}), { label })).widget).toBe("group");
	});

	it("stores a label function without calling it", () => {
		expect(readFormMeta(ui.text(z.string(), { label })).label).toBe(label);
	});

	it("leaves the source schema untouched", () => {
		const field = ui.text(nameRule, { label });
		expect(field).not.toBe(nameRule);
		expect(nameRule.meta()).toBeUndefined();
		expect(field.safeParse("  ").success).toBe(false);
		expect(field.parse(" Ada ")).toBe("Ada");
	});

	it("ignores Zod's own keys, including id", () => {
		const schema = z.string().meta({ description: "d", id: "Name", title: "t" });
		expect(readFormMeta(ui.text(schema, { label }))).toEqual({ label, widget: "text" });
	});

	it("rejects a schema of the wrong type", () => {
		// @ts-expect-error a string schema is not a number field
		ui.number(z.string(), { label });
		// @ts-expect-error a number schema is not a select
		ui.select(z.number(), { label });
		// @ts-expect-error a boolean schema is not a text field
		ui.text(z.boolean(), { label });
		// @ts-expect-error the label is required
		ui.text(z.string(), {});
		expect(true).toBe(true);
	});
});
