import { Button, Section, Text } from "react-email";
import { EmailLayout } from "../email-layout";
import { emailClassNames, emailStyles } from "../email-styles";

export type VerifyEmailEmailProps = {
	actionLabel?: string;
	actionUrl: string;
	brandName?: string;
	brandUrl?: string;
	expiresInMinutes: number;
	name: string;
};

const VerifyEmailEmail = ({
	actionLabel = "Confirm my email",
	actionUrl,
	brandName = "Gentleman's Stack",
	brandUrl = "https://example.com",
	expiresInMinutes,
	name,
}: VerifyEmailEmailProps) => (
	<EmailLayout brandName={brandName} brandUrl={brandUrl} preview="Confirm your email address.">
		<Text className={emailClassNames.heading} style={emailStyles.heading}>
			Confirm your email
		</Text>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			Hi {name}, confirm that this address is yours. The link works for {expiresInMinutes} minutes.
		</Text>
		<Section style={emailStyles.buttonSection}>
			<Button className={emailClassNames.button} href={actionUrl} style={emailStyles.button}>
				{actionLabel}
			</Button>
		</Section>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			If you did not ask for this, ignore this mail. Nothing changes until you confirm.
		</Text>
	</EmailLayout>
);

export default VerifyEmailEmail;
