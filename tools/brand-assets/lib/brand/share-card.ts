/**
 * The `shareCard` target: a 1200x630 card of the built-in `text` layout (the lockup, an eyebrow, a headline and a footer on the
 * dark ground). It is one `cards` entry with fixed size and theme; use `cards` for any other size, theme or layout.
 */
import { z } from "zod";

export const shareCardOptions = z.strictObject({
	address: z.string(),
	eyebrow: z.string(),
	facts: z.string(),
	headline: z.string(),
	file: z.string(),
});
export type ShareCardOptions = z.infer<typeof shareCardOptions>;
