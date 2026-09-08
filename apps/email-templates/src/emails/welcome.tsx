import { Button, Section, Text } from "react-email";
import { EmailLayout } from "../email-layout";
import { emailClassNames, emailStyles } from "../email-styles";

export type WelcomeEmailProps = {
	actionLabel?: string;
	actionUrl: string;
	brandName?: string;
	brandUrl?: string;
	name: string;
};

const WelcomeEmail = ({
	actionLabel = "Get started",
	actionUrl,
	brandName = "Gentleman's Stack",
	brandUrl = "https://example.com",
	name,
}: WelcomeEmailProps) => (
	<EmailLayout brandName={brandName} brandUrl={brandUrl} preview={`Welcome, ${name}.`}>
		<Text className={emailClassNames.heading} style={emailStyles.heading}>
			Hey {name}, welcome aboard!
		</Text>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			Your account is ready. Click below to get started.
		</Text>
		<Section style={emailStyles.buttonSection}>
			<Button className={emailClassNames.button} href={actionUrl} style={emailStyles.button}>
				{actionLabel}
			</Button>
		</Section>
	</EmailLayout>
);

export default WelcomeEmail;
