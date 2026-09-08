import { render } from "@react-email/render";
import type { ReactElement } from "react";

export type RenderedEmail = {
	html: string;
	text: string;
};

export const renderEmail = async (template: ReactElement): Promise<RenderedEmail> => {
	const [html, text] = await Promise.all([render(template), render(template, { plainText: true })]);
	return { html, text };
};
