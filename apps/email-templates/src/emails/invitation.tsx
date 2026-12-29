import { Button, Section, Text } from "react-email";
import { EmailLayout } from "../email-layout";
import { emailClassNames, emailStyles } from "../email-styles";

export type InvitationEmailProps = {
	actionLabel?: string;
	actionUrl: string;
	brandName?: string;
	brandUrl?: string;
	expiresInDays: number;
	inviterName: string;
	workspaceName: string;
};

const InvitationEmail = ({
	actionLabel = "See the invitation",
	actionUrl,
	brandName = "Gentleman's Stack",
	brandUrl = "https://example.com",
	expiresInDays,
	inviterName,
	workspaceName,
}: InvitationEmailProps) => (
	<EmailLayout brandName={brandName} brandUrl={brandUrl} preview={`${inviterName} invited you to join ${workspaceName}.`}>
		<Text className={emailClassNames.heading} style={emailStyles.heading}>
			Join {workspaceName}
		</Text>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			{inviterName} invited you to join the workspace {workspaceName}. Sign in with this email address to accept. The link works
			once, for {expiresInDays} days.
		</Text>
		<Section style={emailStyles.buttonSection}>
			<Button className={emailClassNames.button} href={actionUrl} style={emailStyles.button}>
				{actionLabel}
			</Button>
		</Section>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			If you did not expect this, ignore this mail. Nobody is added until you accept.
		</Text>
	</EmailLayout>
);

export default InvitationEmail;
