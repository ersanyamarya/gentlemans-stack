import type { CSSProperties } from "react";

export const emailStyles = {
	body: {
		backgroundColor: "#F4F4F5",
		fontFamily: "Arial, sans-serif",
		margin: "0",
		padding: "0",
	} satisfies CSSProperties,
	brand: {
		color: "#71717A",
		fontSize: "14px",
		fontWeight: "700",
		letterSpacing: "2px",
		lineHeight: "20px",
		margin: "0",
	} satisfies CSSProperties,
	button: {
		backgroundColor: "#18181B",
		borderRadius: "999px",
		color: "#FFFFFF",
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
		backgroundColor: "#FFFFFF",
		border: "1px solid #E4E4E7",
		borderRadius: "16px",
		margin: "40px auto",
		maxWidth: "560px",
		padding: "32px",
	} satisfies CSSProperties,
	footer: {
		color: "#71717A",
		fontSize: "14px",
		lineHeight: "20px",
		margin: "20px 0 0",
	} satisfies CSSProperties,
	footerLink: {
		color: "#18181B",
		textDecoration: "underline",
	} satisfies CSSProperties,
	heading: {
		color: "#18181B",
		fontSize: "28px",
		fontWeight: "700",
		lineHeight: "36px",
		margin: "0 0 24px",
	} satisfies CSSProperties,
	rule: {
		borderColor: "#E4E4E7",
		margin: "32px 0 0",
	} satisfies CSSProperties,
	text: {
		color: "#3F3F46",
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
			background-color: #09090B !important;
		}

		.${emailClassNames.container} {
			background-color: #18181B !important;
			border-color: #3F3F46 !important;
		}

		.${emailClassNames.brand} {
			color: #A1A1AA !important;
		}

		.${emailClassNames.heading} {
			color: #FAFAFA !important;
		}

		.${emailClassNames.text},
		.${emailClassNames.footer} {
			color: #D4D4D8 !important;
		}

		.${emailClassNames.footerLink} {
			color: #FAFAFA !important;
		}

		.${emailClassNames.button} {
			background-color: #FAFAFA !important;
			color: #09090B !important;
		}

		.${emailClassNames.rule} {
			border-color: #3F3F46 !important;
		}
	}
`;
