import { WORKSPACE_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { z } from "zod";
import { m } from "../paraglide/messages.js";

/*
 * Form schema pattern (copy it for every form that uses `useAppForm`).
 *
 * - A schema is built once, at module load, but its messages are not: every message is a Zod 4 `error` function, so it
 *   runs when an issue is produced and reads the current locale then. A plain string (`.min(1, m.form_required())`)
 *   would be evaluated at load time and stay in the startup language after a language switch.
 * - Reuse the shared limits from `@gentlemans-stack/workspace-model` (for example `WORKSPACE_NAME_MAX_LENGTH`) so the form
 *   and the contract agree on one number.
 * - Compose a form schema with `z.object({ ... })` from these builders and pass it as `validators: { onChange: schema }`.
 */

const required = { error: () => m.form_required() };
const tooLong = (max: number) => ({ error: () => m.form_too_long({ max }) });

/** A trimmed, non-empty string, optionally limited to `max` characters. */
export const requiredText = ({ max }: { max?: number } = {}) => {
	const text = z.string().trim().min(1, required);
	return max === undefined ? text : text.max(max, tooLong(max));
};

/** The longest email address RFC 5321 allows. */
export const EMAIL_MAX_LENGTH = 254;

/** A trimmed, non-empty email address of at most `max` characters. */
export const email = ({ max = EMAIL_MAX_LENGTH }: { max?: number } = {}) =>
	z
		.string()
		.trim()
		.min(1, required)
		.max(max, tooLong(max))
		.pipe(z.email({ error: () => m.form_email_invalid() }));

/** A password of at least `min` characters (not trimmed: spaces are valid characters). */
export const password = ({ min }: { min: number }) => z.string().min(min, { error: () => m.form_too_short({ min }) });

/** An empty string, or a valid URL. */
export const optionalUrl = () =>
	z.union([z.literal(""), z.url({ error: () => m.form_url_invalid() })], { error: () => m.form_url_invalid() });

/** An optional number of at least `min`; an empty field is `undefined`. */
export const optionalNumber = ({ min }: { min: number }) =>
	z
		.number()
		.min(min, { error: () => m.form_number_min({ min }) })
		.optional();

export const workspaceNameSchema = requiredText({ max: WORKSPACE_NAME_MAX_LENGTH });
