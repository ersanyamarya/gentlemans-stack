import { createFileRoute } from "@tanstack/react-router";
import { ResetPassword } from "../features/recovery/reset-password";

export const Route = createFileRoute("/reset-password")({ component: ResetPassword });
