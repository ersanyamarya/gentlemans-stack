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
});
