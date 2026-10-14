import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { sendEmail } from "./send-email";

describe("sendEmail", () => {
	it("renders a template and delegates delivery to the injected sender", async () => {
		const delivery = { messageId: "message-1" };
		const sender = { send: vi.fn().mockResolvedValue(delivery) };
		const template = ({ name }: { name: string }) => createElement("p", null, `Hello ${name}`);

		const result = await sendEmail(sender, {
			props: { name: "Ada" },
			subject: "Welcome",
			template,
			to: ["ada@example.com"],
		});

		expect(result).toBe(delivery);
		expect(sender.send).toHaveBeenCalledOnce();
		expect(sender.send).toHaveBeenCalledWith({
			html: expect.stringContaining("Hello Ada"),
			subject: "Welcome",
			text: expect.stringContaining("Hello Ada"),
			to: ["ada@example.com"],
		});
	});

	it("passes a per-message from only when one is given", async () => {
		const sender = { send: vi.fn().mockResolvedValue({}) };
		const template = () => createElement("p", null, "Hi");

		await sendEmail(sender, { from: "billing@example.com", props: {}, subject: "Invoice", template, to: "ada@example.com" });
		await sendEmail(sender, { props: {}, subject: "Invoice", template, to: "ada@example.com" });

		expect(sender.send.mock.calls[0]?.[0]).toMatchObject({ from: "billing@example.com" });
		expect(sender.send.mock.calls[1]?.[0]).not.toHaveProperty("from");
	});
});
