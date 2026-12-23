import { Button, Section, Text } from "react-email";
import { EmailLayout } from "../email-layout";
import { emailClassNames, emailStyles } from "../email-styles";

export type ResetPasswordEmailProps = {
	actionLabel?: string;
	actionUrl: string;
	brandName?: string;
	brandUrl?: string;
	expiresInMinutes: number;
	name: string;
};

const ResetPasswordEmail = ({
	actionLabel = "Choose a new password",
	actionUrl,
	brandName = "Gentleman's Stack",
	brandUrl = "https://example.com",
	expiresInMinutes,
	name,
}: ResetPasswordEmailProps) => (
	<EmailLayout brandName={brandName} brandUrl={brandUrl} preview="Choose a new password for your account.">
		<Text className={emailClassNames.heading} style={emailStyles.heading}>
			Reset your password
		</Text>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			Hi {name}, we got a request to reset the password of your account. The link works for {expiresInMinutes} minutes.
		</Text>
		<Section style={emailStyles.buttonSection}>
			<Button className={emailClassNames.button} href={actionUrl} style={emailStyles.button}>
				{actionLabel}
			</Button>
		</Section>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			If you did not ask for this, ignore this mail. Your password stays as it is.
		</Text>
	</EmailLayout>
);

export default ResetPasswordEmail;
