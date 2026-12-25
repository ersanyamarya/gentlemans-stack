import type { APIRequestContext, Page } from "@playwright/test";
import { expect } from "@playwright/test";

/** Mailpit's web port (LOCAL_INFRA), which also serves its HTTP API. */
const MAILPIT_URL = `http://localhost:${process.env.MAILPIT_UI_PORT ?? 8025}`;

const TOKEN_LINK = /https?:\/\/\S+#token=[\w.%-]+/u;

/**
 * The link in the newest mail to `to` with this subject. It polls, because IAM sends after it has answered. The link holds a
 * token: pass it to `goto` only, never to a title, a log or an assertion message.
 */
export const mailedLink = async ({ api, subject, to }: { api: APIRequestContext; subject: string; to: string }) => {
	const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
	let id: string | undefined;
	await expect
		.poll(
			async () => {
				const response = await api.get(`${MAILPIT_URL}/api/v1/search?query=${query}`).catch(() => {
					throw new Error(`Could not reach Mailpit at ${MAILPIT_URL}. Start it with pnpm infra:up.`);
				});
				const { messages } = (await response.json()) as { messages: { ID: string }[] };
				id = messages[0]?.ID;
				return Boolean(id);
			},
			{ message: `a "${subject}" mail in Mailpit`, timeout: 15_000 }
		)
		.toBe(true);
	const { Text } = (await (await api.get(`${MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text: string };
	const link = Text.match(TOKEN_LINK)?.[0];
	if (!link) {
		throw new Error(`The "${subject}" mail has no link with a token.`);
	}
	return link;
};

/** Confirms the signed-in person's address the way a person does: the link in the sign-up mail, then the button. */
export const confirmEmail = async ({ email, page }: { email: string; page: Page }) => {
	await page.goto(await mailedLink({ api: page.context().request, subject: "Confirm your email", to: email }));
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "Confirm my email" }).click();
	await expect(page.getByRole("status")).toHaveText("Your email is confirmed.");
};
