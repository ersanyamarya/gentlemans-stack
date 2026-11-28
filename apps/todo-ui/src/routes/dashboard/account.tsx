import { Tabs, TabsContent, TabsList, TabsTrigger } from "@gentlemans-stack/design-system";
import { createFileRoute } from "@tanstack/react-router";
import { PasswordForm } from "../../features/account/password-form";
import { ProfileForm } from "../../features/account/profile-form";
import { SessionList } from "../../features/account/session-list";
import { PageHeader } from "../../features/dashboard/page-header";
import { m } from "../../paraglide/messages.js";

export const AccountPage = () => (
	<>
		<PageHeader description={m.account_intro()} title={m.account_title()} />
		<Tabs defaultValue="profile">
			<TabsList>
				<TabsTrigger value="profile">{m.account_tab_profile()}</TabsTrigger>
				<TabsTrigger value="password">{m.account_tab_password()}</TabsTrigger>
				<TabsTrigger value="sessions">{m.account_tab_sessions()}</TabsTrigger>
			</TabsList>
			<TabsContent className="pt-4" value="profile">
				<ProfileForm />
			</TabsContent>
			<TabsContent className="pt-4" value="password">
				<PasswordForm />
			</TabsContent>
			<TabsContent className="pt-4" value="sessions">
				<SessionList />
			</TabsContent>
		</Tabs>
	</>
);

export const Route = createFileRoute("/dashboard/account")({
	component: AccountPage,
	staticData: { title: () => m.account_title() },
});
