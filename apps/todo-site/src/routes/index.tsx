import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "../features/landing/landing-page";
import { siteConfig } from "../lib/site-config";

export const Route = createFileRoute("/")({ component: () => <LandingPage config={siteConfig} /> });
