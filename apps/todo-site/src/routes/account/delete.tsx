import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "../../features/account/account-page";
import { siteConfig } from "../../lib/site-config";

export const Route = createFileRoute("/account/delete")({ component: () => <AccountPage config={siteConfig} intent="delete" /> });
