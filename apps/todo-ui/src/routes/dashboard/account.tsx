import { Tabs, TabsContent, TabsList, TabsTrigger } from "@gentlemans-stack/design-system";
import { createFileRoute } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { PasswordForm } from "../../features/account/password-form";
import { ProfileForm } from "../../features/account/profile-form";
import { SessionList } from "../../features/account/session-list";
import { m } from "../../paraglide/messages.js";

export const AccountPage = () => (
	<>
		<div className="flex flex-col gap-1">
			<p className="font-medium text-muted-foreground text-sm uppercase tracking-widest">{m.account_eyebrow()}</p>
			<h1 className="text-balance font-bold text-4xl tracking-tight">{m.account_title()}</h1>
			<p className="max-w-xl text-pretty text-muted-foreground">{m.account_intro()}</p>
		</div>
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
	staticData: { nav: { icon: UserRound, label: () => m.nav_account(), order: 80 } },
});
