import { createQueueConnector } from "@gentlemans-stack/queue-connector";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { createSMTPEmailConnector } from "@gentlemans-stack/smtp-email-connector";
import type { log } from "evlog";
import type { SendInvitation, StartedSignIn, StartSignInParams } from "../types";
import { createBetterAuthAccounts } from "./accounts";
import type { loadSignInConfig } from "./config";
import { authMailQueue, createAuthMailJob } from "./email/auth-mail-job";
import { createAuthMailer, createDisabledAuthMailer } from "./email/auth-mailer";
import { createBetterAuthSignIn } from "./method";

/** A mail server that stops answering must not leave sends open for Nodemailer's default of minutes. */
const SMTP_TIMEOUT_MS = 5000;

type StartAuthMailParams = {
	email: ReturnType<typeof loadSignInConfig>["email"];
	logger: typeof log;
	rateLimiter: RateLimiter;
	redisUri: string;
};

/** Connects the mail server and the queue, and starts the worker. */
const startAuthMail = async ({ email, logger, rateLimiter, redisUri }: StartAuthMailParams) => {
	const { smtpHost, smtpPassword, smtpPort, smtpSecure, smtpUser, from, webAppUrl } = email;
	const smtpConnector = createSMTPEmailConnector(logger, {
		from,
		name: "iam-service-smtp",
		smtp: {
			auth: smtpUser && smtpPassword ? { pass: smtpPassword, user: smtpUser } : undefined,
			connectionTimeout: SMTP_TIMEOUT_MS,
			greetingTimeout: SMTP_TIMEOUT_MS,
			host: smtpHost,
			port: smtpPort,
			secure: smtpSecure,
			socketTimeout: SMTP_TIMEOUT_MS,
		},
	});
	const { healthCheck: smtpHealthCheck, name: smtpName } = await smtpConnector.connect();
	// The prefix keeps every key under `iam-service:`, the only one this service's Redis user may touch (LOCAL_INFRA/redis/acl.d).
	const queueConnector = createQueueConnector(logger, {
		name: "iam-service-queue",
		prefix: "iam-service:queue",
		uri: redisUri,
	});
	const { healthCheck: queueHealthCheck, name: queueName } = await queueConnector.connect();
	const mailQueue = queueConnector.getConnection().createQueue(authMailQueue);
	const mailJob = createAuthMailJob({ emailSender: smtpConnector.getConnection(), logger, webAppUrl });
	// The worker runs in this process. It only needs the queue and the mail server, so it can move to its own later.
	mailQueue.process(mailJob.handle, mailJob.onFailed);
	const mailer = createAuthMailer({
		logger,
		queue: mailQueue,
		rateLimiter,
		// Stryker disable next-line all: without `enqueuedAt` the age check compares NaN, so a fresh mail is sent the same way
		sendNow: (mail) => mailJob.handle(mail, { attempt: 1, enqueuedAt: Date.now() }),
	});

	return {
		getHealthData: async () => ({ [queueName]: await queueHealthCheck(), [smtpName]: await smtpHealthCheck() }),
		mailer,
		stop: async () => {
			// Mails still being queued use Redis, and MongoDB for the rate limit. Then the worker finishes its running sends.
			await mailer.drain();
			await queueConnector.disconnect();
			await smtpConnector.disconnect();
		},
	};
};

export const startSignIn = async ({
	appName,
	baseURL,
	config,
	logger,
	rateLimiter,
	sendsMail = true,
}: StartSignInParams<ReturnType<typeof loadSignInConfig>>) => {
	const { appleClientIds, appleKeyId, applePrivateKey, appleTeamId, googleClientIds, googleClientSecret } = config;
	const { discordClientId, discordClientSecret, githubClientId, githubClientSecret } = config;
	const redisUri = sendsMail ? config.redisUri : undefined;
	const apple =
		appleClientIds?.length && appleKeyId && applePrivateKey && appleTeamId
			? { clientIds: appleClientIds, keyId: appleKeyId, privateKey: applePrivateKey, teamId: appleTeamId }
			: undefined;
	const mail = redisUri
		? await startAuthMail({ email: config.email, logger, rateLimiter, redisUri })
		: { getHealthData: async () => ({}), mailer: createDisabledAuthMailer(logger), stop: async () => undefined };
	const method = createBetterAuthSignIn({
		appName,
		baseURL,
		deleteUserRateLimit: config.deleteUserRateLimit,
		mailer: mail.mailer,
		passkeyRpId: config.passkeyRpId,
		returnAddresses: config.returnAddresses,
		signUpRateLimit: config.signUpRateLimit,
		socialProviders: {
			apple,
			discord:
				discordClientId && discordClientSecret ? { clientId: discordClientId, clientSecret: discordClientSecret } : undefined,
			github: githubClientId && githubClientSecret ? { clientId: githubClientId, clientSecret: githubClientSecret } : undefined,
			google:
				googleClientIds?.length && googleClientSecret ? { clientId: googleClientIds, clientSecret: googleClientSecret } : undefined,
		},
	});
	// Absent with mail off, so an invitation is never reported as mailed.
	const sendInvitation: SendInvitation | undefined = redisUri
		? (invitation) => mail.mailer.send({ ...invitation, kind: "invitation" })
		: undefined;
	return {
		...method,
		accounts: createBetterAuthAccounts({ apple }),
		getHealthData: mail.getHealthData,
		sendInvitation,
		stop: mail.stop,
	} satisfies StartedSignIn;
};
