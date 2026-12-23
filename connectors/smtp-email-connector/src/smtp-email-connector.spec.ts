import { createTransport } from "nodemailer";
import type { Mock } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SMTPEmailConfig } from "./smtp-email-connector.js";
import { createSMTPEmailConnector } from "./smtp-email-connector.js";

vi.mock("nodemailer", () => ({ createTransport: vi.fn() }));

const createTransportMock = createTransport as unknown as Mock;

const transporter = {
	close: vi.fn(),
	sendMail: vi.fn(),
	verify: vi.fn(),
};

const logger = {
	error: vi.fn(),
	info: vi.fn(),
	warn: vi.fn(),
} as unknown as Parameters<typeof createSMTPEmailConnector>[0];

const config: SMTPEmailConfig = {
	from: '"Gentleman\'s Stack" <team@example.com>',
	name: "transactional-email",
	smtp: {
		auth: { pass: "test-pass", user: "test-user" },
		host: "smtp.example.com",
		port: 587,
		secure: false,
	},
};

describe("createSMTPEmailConnector", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		createTransportMock.mockReturnValue(transporter);
		transporter.verify.mockResolvedValue(true);
		transporter.sendMail.mockResolvedValue({
			accepted: ["accepted@example.com"],
			messageId: "message-1",
			rejected: ["rejected@example.com"],
		});
	});

	it("verifies SMTP and reports connected health", async () => {
		const connector = createSMTPEmailConnector(logger, config);
		const info = await connector.connect();

		expect(createTransport).toHaveBeenCalledWith(config.smtp, { from: config.from });
		expect(info.name).toBe("transactional-email");
		await expect(info.healthCheck()).resolves.toEqual({ connected: true, status: "connected" });
		expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ message: "Connected to SMTP server" }));
		expect(logger.warn).not.toHaveBeenCalled();
	});

	it("sets the configured Reply-To as a default for every message", async () => {
		await createSMTPEmailConnector(logger, { ...config, replyTo: "help@example.com" }).connect();

		expect(createTransport).toHaveBeenCalledWith(config.smtp, { from: config.from, replyTo: "help@example.com" });
	});

	it("passes a per-message from through to Nodemailer", async () => {
		const connector = createSMTPEmailConnector(logger, config);
		await connector.connect();

		await connector
			.getConnection()
			.send({ from: "billing@example.com", html: "<p>Hi</p>", subject: "Invoice", text: "Hi", to: "ada@example.com" });

		expect(transporter.sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: "billing@example.com" }));
	});

	it("sends rendered HTML and text and returns delivery metadata", async () => {
		const connector = createSMTPEmailConnector(logger, config);
		await connector.connect();
		const emailClient = connector.getConnection();
		const message = {
			html: "<p>Welcome</p>",
			subject: "Welcome",
			text: "Welcome",
			to: "accepted@example.com",
		};

		await expect(emailClient.send(message)).resolves.toEqual({
			accepted: ["accepted@example.com"],
			messageId: "message-1",
			rejected: ["rejected@example.com"],
		});
		expect(transporter.sendMail).toHaveBeenCalledWith(message);
	});

	it("rejects access before a successful connection", () => {
		const connector = createSMTPEmailConnector(logger, config);

		expect(() => connector.getConnection()).toThrow("SMTP email connector is not connected");
	});

	it("connects and warns when SMTP verification fails, so the service can still start", async () => {
		transporter.verify.mockRejectedValue(new Error("authentication failed"));
		const connector = createSMTPEmailConnector(logger, config);

		const info = await connector.connect();

		await expect(info.healthCheck()).resolves.toEqual({
			connected: false,
			details: { error: "authentication failed" },
			status: "error",
		});
		expect(logger.warn).toHaveBeenCalledWith(
			expect.objectContaining({ details: { error: "authentication failed" }, status: "Error" })
		);
	});

	it("still sends after a failed health check", async () => {
		transporter.verify.mockResolvedValue(false);
		const connector = createSMTPEmailConnector(logger, config);
		const info = await connector.connect();
		await expect(info.healthCheck()).resolves.toEqual({ connected: false, status: "error" });

		await connector.getConnection().send({ html: "<p>Hi</p>", subject: "Hi", text: "Hi", to: "ada@example.com" });

		expect(transporter.sendMail).toHaveBeenCalledOnce();
	});

	it("refuses to send through a client kept after disconnect", async () => {
		const connector = createSMTPEmailConnector(logger, config);
		const info = await connector.connect();
		const emailClient = connector.getConnection();
		await connector.disconnect();

		await expect(emailClient.send({ html: "<p>Hi</p>", subject: "Hi", text: "Hi", to: "ada@example.com" })).rejects.toThrow(
			"SMTP email connector is not connected"
		);
		await expect(info.healthCheck()).resolves.toEqual({ connected: false, status: "disconnected" });
	});

	it("closes the transporter and clears the connection", async () => {
		const connector = createSMTPEmailConnector(logger, config);
		await connector.connect();

		await connector.disconnect();

		expect(transporter.close).toHaveBeenCalledOnce();
		expect(() => connector.getConnection()).toThrow("SMTP email connector is not connected");
	});
});
