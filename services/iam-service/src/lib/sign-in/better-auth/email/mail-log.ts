const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/u;

type LogEvent = (event: { message: string; [key: string]: unknown }) => void;

export type MailLogger = { error: LogEvent; info: LogEvent; warn: LogEvent };

/** SMTP errors quote the recipient in their message, so only values that cannot hold an address or a link get through. */
export const describeMailError = (error: unknown) => {
	const { code, responseCode } = (error ?? {}) as { code?: unknown; responseCode?: unknown };
	return {
		errorCode: typeof code === "string" && ERROR_CODE.test(code) ? code : undefined,
		smtpResponseCode: Number.isInteger(responseCode) ? responseCode : undefined,
	};
};
