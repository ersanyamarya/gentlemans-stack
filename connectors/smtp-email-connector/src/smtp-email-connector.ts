import type { ConnectorFactory, ConnectorInfo, HealthCheck } from "@gentlemans-stack/connector-factory";
import type { SendMailOptions, Transporter } from "nodemailer";
import { createTransport } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport/index.js";

export type SMTPEmailConfig = {
	from: NonNullable<SendMailOptions["from"]>;
	name?: string;
	/** Default Reply-To for every message; a message's own `replyTo` wins. */
	replyTo?: SendMailOptions["replyTo"];
	smtp: SMTPTransport.Options;
};

export type EmailMessage = {
	attachments?: SendMailOptions["attachments"];
	from?: SendMailOptions["from"];
	headers?: SendMailOptions["headers"];
	html: string;
	replyTo?: SendMailOptions["replyTo"];
	subject: string;
	text: string;
	to: NonNullable<SendMailOptions["to"]>;
};

export type EmailDelivery = {
	accepted: string[];
	messageId: string;
	rejected: string[];
};

export type EmailClient = {
	send: (message: EmailMessage) => Promise<EmailDelivery>;
};

const normalizeAddresses = (addresses: unknown[]): string[] => addresses.map(String);

export const createSMTPEmailConnector: ConnectorFactory<SMTPEmailConfig, EmailClient> = (logger, { from, name, replyTo, smtp }) => {
	let connected = false;
	let transporter: Transporter<SMTPTransport.SentMessageInfo> | undefined;

	const healthCheck = async (): Promise<HealthCheck> => {
		if (!transporter) {
			return { connected: false, status: "disconnected" };
		}

		try {
			connected = await transporter.verify();
			return { connected, status: connected ? "connected" : "error" };
		} catch (error: unknown) {
			connected = false;
			return {
				connected,
				details: { error: error instanceof Error ? error.message : String(error) },
				status: "error",
			};
		}
	};

	const emailClient: EmailClient = {
		send: async (message) => {
			if (!(transporter && connected)) {
				throw new Error("SMTP email connector is not connected");
			}

			const result = await transporter.sendMail(message);
			logger.info({ message: "Email accepted by SMTP server", messageId: result.messageId, name, status: "Sent" });

			return {
				accepted: normalizeAddresses(result.accepted),
				messageId: result.messageId,
				rejected: normalizeAddresses(result.rejected),
			};
		},
	};

	return {
		connect: async (): Promise<ConnectorInfo> => {
			logger.info({ message: "Connecting to SMTP server", name, status: "Connecting" });
			transporter = createTransport(smtp, { from, replyTo });

			const health = await healthCheck();
			if (!health.connected) {
				logger.error({ details: health.details, message: "SMTP connection failed", name, status: "Error" });
				throw new Error("Unable to connect to SMTP server");
			}

			logger.info({ message: "Connected to SMTP server", name, status: "✅ Connected" });
			return { healthCheck, name: name ?? "smtp-email" };
		},
		disconnect: () => {
			transporter?.close();
			transporter = undefined;
			connected = false;
			logger.info({ message: "Disconnected from SMTP server", name, status: "Disconnected" });
		},
		getConnection: () => {
			if (!(transporter && connected)) {
				throw new Error("SMTP email connector is not connected");
			}
			return emailClient;
		},
	};
};
