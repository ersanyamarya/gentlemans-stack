import { render } from "@react-email/render";
import type { ReactElement } from "react";

/** A React Email component: props in, a renderable element out. */
export type EmailTemplate<TProps> = (props: TProps) => ReactElement;

/** A transport capable of delivering rendered email content. */
export type EmailSender<TDelivery> = {
	send: (message: { html: string; subject: string; text: string; to: string | string[] }) => Promise<TDelivery>;
};

export type SendEmailInput<TProps> = {
	props: TProps;
	subject: string;
	template: EmailTemplate<TProps>;
	to: string | string[];
};

/**
 * Renders a React Email component to HTML and plaintext, then delegates delivery to the injected sender.
 */
export const sendEmail = async <TProps, TDelivery>(
	emailSender: EmailSender<TDelivery>,
	input: SendEmailInput<TProps>
): Promise<TDelivery> => {
	const { props, subject, template, to } = input;
	const element = template(props);

	const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);

	return emailSender.send({ html, subject, text, to });
};
