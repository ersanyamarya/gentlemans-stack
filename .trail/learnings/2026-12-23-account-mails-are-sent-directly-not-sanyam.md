---
title: "Account mails are sent directly, not through a queue"
author: Sanyam
date: 2026-12-23
branch: feat/email-delivery
cost: { minutes: 1, tokens: 3596 }
id: l-862a4253
scope: repo
status: active
src: agent
touches:
  - services/iam-service/src/lib/auth.ts
---

createAuthMailer in services/iam-service/src/lib/email/auth-mailer.ts sends password reset and verification mails with a direct SMTP call that the sendResetPassword and sendVerificationEmail callbacks do not wait for. BullMQ was chosen first and then dropped for now to keep the first version small, so there are no retries: a failed mail is one log line. The callbacks do not await because waiting shows whether an account exists. The send runs after the response, so Cloud Run needs instance-based billing.
