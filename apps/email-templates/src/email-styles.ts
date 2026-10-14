import type { CSSProperties } from "react";
import { emailColors, emailFontFamily, emailRadius } from "./email-tokens.g";

// Every color comes from ui-libs/design-tokens (via email-tokens.g.ts); never type a hex value in this file.
const { dark, light } = emailColors;

export const emailStyles = {
	body: {
		backgroundColor: light.surface,
		fontFamily: emailFontFamily,
		margin: "0",
		padding: "0",
	} satisfies CSSProperties,
	brand: {
		color: light.textSecondary,
		fontSize: "14px",
		fontWeight: "700",
		letterSpacing: "2px",
		lineHeight: "20px",
		margin: "0",
	} satisfies CSSProperties,
	button: {
		backgroundColor: light.accent,
		borderRadius: "999px",
		color: light.onAccent,
		display: "inline-block",
		fontSize: "16px",
		fontWeight: "600",
		lineHeight: "24px",
		padding: "12px 20px",
		textDecoration: "none",
	} satisfies CSSProperties,
	buttonSection: {
		margin: "28px 0",
	} satisfies CSSProperties,
	container: {
		backgroundColor: light.background,
		border: `1px solid ${light.border}`,
		borderRadius: `${emailRadius.card}px`,
		margin: "40px auto",
		maxWidth: "560px",
		padding: "32px",
	} satisfies CSSProperties,
	footer: {
		color: light.textSecondary,
		fontSize: "14px",
		lineHeight: "20px",
		margin: "20px 0 0",
	} satisfies CSSProperties,
	footerLink: {
		color: light.accent,
		textDecoration: "underline",
	} satisfies CSSProperties,
	heading: {
		color: light.text,
		fontSize: "28px",
		fontWeight: "700",
		lineHeight: "36px",
		margin: "0 0 24px",
	} satisfies CSSProperties,
	rule: {
		borderColor: light.border,
		margin: "32px 0 0",
	} satisfies CSSProperties,
	text: {
		color: light.textSecondary,
		fontSize: "16px",
		lineHeight: "24px",
		margin: "0 0 16px",
	} satisfies CSSProperties,
} as const;

export const emailClassNames = {
	body: "app-email-body",
	brand: "app-email-brand",
	button: "app-email-button",
	container: "app-email-container",
	footer: "app-email-footer",
	footerLink: "app-email-footer-link",
	heading: "app-email-heading",
	rule: "app-email-rule",
	text: "app-email-text",
} as const;

export const emailDarkModeStyles = `
	@media (prefers-color-scheme: dark) {
		.${emailClassNames.body} {
			background-color: ${dark.background} !important;
		}

		.${emailClassNames.container} {
			background-color: ${dark.raised} !important;
			border-color: ${dark.border} !important;
		}

		.${emailClassNames.brand} {
			color: ${dark.textSecondary} !important;
		}

		.${emailClassNames.heading} {
			color: ${dark.text} !important;
		}

		.${emailClassNames.text},
		.${emailClassNames.footer} {
			color: ${dark.textSecondary} !important;
		}

		.${emailClassNames.footerLink} {
			color: ${dark.accent} !important;
		}

		.${emailClassNames.button} {
			background-color: ${dark.accent} !important;
			color: ${dark.onAccent} !important;
		}

		.${emailClassNames.rule} {
			border-color: ${dark.border} !important;
		}
	}
`;
