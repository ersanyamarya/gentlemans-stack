import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "../../features/account/account-page";
import { siteConfig } from "../../lib/site-config";

export const Route = createFileRoute("/account/restore")({ component: () => <AccountPage config={siteConfig} intent="restore" /> });
