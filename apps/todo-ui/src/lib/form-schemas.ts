import { INVITABLE_ROLES, INVITE_EMAIL_MAX_LENGTH, WORKSPACE_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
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
 * - Domain pieces that more than one form needs live here too (`inviteEmail`, `invitableRole`, `inviteRowsSchema`).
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
const EMAIL_MAX_LENGTH = 254;

/** A trimmed, non-empty email address of at most `max` characters. */
export const email = ({ max = EMAIL_MAX_LENGTH }: { max?: number } = {}) =>
	z
		.string()
		.trim()
		.min(1, required)
		.max(max, tooLong(max))
		.pipe(z.email({ error: () => m.form_email_invalid() }));

const PASSWORD_MIN_LENGTH = 8;

/** A password of at least `min` (default 8) characters (not trimmed: spaces are valid characters). */
export const password = ({ min = PASSWORD_MIN_LENGTH }: { min?: number } = {}) =>
	z.string().min(min, { error: () => m.form_too_short({ min }) });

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

/** An invitee address: a trimmed email within the length the invitations API accepts. */
const inviteEmail = () => email({ max: INVITE_EMAIL_MAX_LENGTH });

/** A role an invitation can grant (an owner is never invited). */
const invitableRole = () => z.enum(INVITABLE_ROLES);

/** The rows of a bulk invite: 1 to `max` of them, and no address twice (compared trimmed and lower-cased). */
export const inviteRowsSchema = ({ max }: { max: number }) =>
	z
		.object({
			invites: z
				.array(z.object({ email: inviteEmail(), role: invitableRole() }))
				.min(1)
				.max(max),
		})
		.superRefine(({ invites }, ctx) => {
			const seen = new Set<string>();
			invites.forEach((invite, index) => {
				const key = invite.email.trim().toLowerCase();
				if (seen.has(key)) {
					ctx.addIssue({ code: "custom", message: m.ws_invite_duplicate(), path: ["invites", index, "email"] });
				}
				seen.add(key);
			});
		});
