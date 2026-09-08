/** biome-ignore-all lint/performance/noBarrelFile: package entry point re-exports email templates and rendering utilities */

export { default as NotificationEmail, type NotificationEmailProps } from "./emails/notification";
export { default as WelcomeEmail, type WelcomeEmailProps } from "./emails/welcome";
export { type RenderedEmail, renderEmail } from "./render-email";
