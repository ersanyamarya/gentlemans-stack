import type { ReactNode } from "react";
import { Body, Container, Head, Hr, Html, Link, Preview, Section, Text } from "react-email";
import { emailClassNames, emailDarkModeStyles, emailStyles } from "./email-styles";

const PROTOCOL_PREFIX_REGEX = /^https?:\/\//;

export type EmailLayoutProps = {
	brandName: string;
	brandUrl: string;
	children: ReactNode;
	preview: string;
};

export const EmailLayout = ({ brandName, brandUrl, children, preview }: EmailLayoutProps) => (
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
			</Container>
		</Body>
	</Html>
);
