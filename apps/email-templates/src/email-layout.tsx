import type { ReactNode } from "react";
import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "react-email";
import { emailClassNames, emailDarkModeStyles, emailStyles } from "./email-styles";

const PROTOCOL_PREFIX_REGEX = /^https?:\/\//u;

export type EmailLayoutProps = {
	brandName: string;
	brandUrl: string;
	children: ReactNode;
	preview: string;
	/** Set on marketing emails only. Transactional emails (verification, deletion, support) carry no unsubscribe link. */
	unsubscribeUrl?: string;
};

export const EmailLayout = ({ brandName, brandUrl, children, preview, unsubscribeUrl }: EmailLayoutProps) => (
	<Html lang="en">
		<Head>
			<meta content="light dark" name="color-scheme" />
			<meta content="light dark" name="supported-color-schemes" />
			<style>{emailDarkModeStyles}</style>
		</Head>
		<Preview>{preview}</Preview>
		<Body className={emailClassNames.body} style={emailStyles.body}>
			<Container className={emailClassNames.container} style={emailStyles.container}>
				<Section>
					<Text className={emailClassNames.brand} style={emailStyles.brand}>
						{brandName.toUpperCase()}
					</Text>
				</Section>
				{children}
				<Hr className={emailClassNames.rule} style={emailStyles.rule} />
				<Text className={emailClassNames.footer} style={emailStyles.footer}>
					{brandName} ·{" "}
					<Link className={emailClassNames.footerLink} href={brandUrl} style={emailStyles.footerLink}>
						{brandUrl.replace(PROTOCOL_PREFIX_REGEX, "")}
					</Link>
				</Text>
				{unsubscribeUrl ? (
					<Text className={emailClassNames.footer} style={{ ...emailStyles.footer, margin: "8px 0 0" }}>
						You get these emails because you have an account with {brandName}. Prefer not to?{" "}
						<Link className={emailClassNames.footerLink} href={unsubscribeUrl} style={emailStyles.footerLink}>
							Unsubscribe
						</Link>
						.
					</Text>
				) : null}
			</Container>
		</Body>
	</Html>
);
