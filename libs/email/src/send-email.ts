import type { EmailClient, EmailDelivery } from "@gentlemans-stack/connectors/smtp-email-connector";
import { render } from "@react-email/render";
import type { ReactElement } from "react";

/** A React Email component: props in, a renderable element out. */
export type EmailTemplate<TProps> = (props: TProps) => ReactElement;

export type SendEmailInput<TProps> = {
	to: string | string[];
	subject: string;
	/** The React Email component to render — supplied by whatever app authors it (e.g. `apps/email-templates`). */
	template: EmailTemplate<TProps>;
	props: TProps;
};

/**
 * Renders a React Email component to HTML + plaintext and sends it through the given SMTP
 * connector. Takes a template component and its props, not a hardcoded template name — this stays
 * product-agnostic, and any mail host reachable over SMTP (self-hosted, Mailgun/SES/Postmark's
 * SMTP endpoints, a local dev mailbox) works without code changes here.
 */
export const sendEmail = async <TProps>(emailClient: EmailClient, input: SendEmailInput<TProps>): Promise<EmailDelivery> => {
	const { props, subject, template, to } = input;
	const element = template(props);

	const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);

	return emailClient.send({ html, subject, text, to });
};
