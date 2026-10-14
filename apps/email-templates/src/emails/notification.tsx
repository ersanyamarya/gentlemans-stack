import { Button, Section, Text } from "react-email";
import { EmailLayout } from "../email-layout";
import { emailClassNames, emailStyles } from "../email-styles";

export type NotificationEmailProps = {
	actionLabel?: string;
	actionUrl?: string;
	body: string;
	brandName?: string;
	brandUrl?: string;
	title: string;
	unsubscribeUrl?: string;
};

const NotificationEmail = ({
	actionLabel = "View details",
	actionUrl,
	body,
	brandName = "Gentleman's Stack",
	brandUrl = "https://example.com",
	title,
	unsubscribeUrl,
}: NotificationEmailProps) => (
	<EmailLayout brandName={brandName} brandUrl={brandUrl} preview={title} unsubscribeUrl={unsubscribeUrl}>
		<Text className={emailClassNames.heading} style={emailStyles.heading}>
			{title}
		</Text>
		<Text className={emailClassNames.text} style={emailStyles.text}>
			{body}
		</Text>
		{actionUrl ? (
			<Section style={emailStyles.buttonSection}>
				<Button className={emailClassNames.button} href={actionUrl} style={emailStyles.button}>
					{actionLabel}
				</Button>
			</Section>
		) : null}
	</EmailLayout>
);

export default NotificationEmail;
