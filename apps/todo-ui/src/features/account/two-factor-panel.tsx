import { Badge, toast } from "@gentlemans-stack/design-system";
import { defineLayout, SchemaFields, ui, useAppForm } from "@gentlemans-stack/design-system/form";
import { useMutation } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useState } from "react";
import { z } from "zod";
import { authClient } from "../../lib/auth-client";
import { unwrap } from "../../lib/auth-result";
import { schemaFieldsLabels } from "../../lib/form-labels";
import { useFormDialog } from "../../lib/use-form-dialog";
import { m } from "../../paraglide/messages.js";
import { AccountBlock } from "./account-section";
import { PasswordConfirmForm } from "./password-confirm-form";

type Setup = { backupCodes: string[]; totpURI: string };

const TOTP_LENGTH = 6;
const DIGITS = /^\d+$/u;

const codeSchema = z.object({
	code: ui.text(
		z
			.string()
			.length(TOTP_LENGTH, { error: () => m.account_2fa_code_invalid() })
			.regex(DIGITS, { error: () => m.account_2fa_code_invalid() }),
		{
			autoComplete: "one-time-code",
			label: () => m.account_2fa_code(),
		}
	),
});

const codeLayout = defineLayout(codeSchema, { rows: ["code"] });

const secretOf = (uri: string) => new URL(uri).searchParams.get("secret") ?? "";

const VerifyCode = ({ onVerified }: { onVerified: () => void }) => {
	const onSubmit = useFormDialog({
		submit: async (value: { code: string }) => {
			await unwrap(authClient.twoFactor.verifyTotp({ code: value.code }));
			onVerified();
		},
	});
	const form = useAppForm({ onSubmit, schema: codeSchema });

	return (
		<form.AppForm>
			<form.Form className="flex flex-col gap-4">
				<SchemaFields labels={schemaFieldsLabels()} layout={codeLayout} />
				<div>
					<form.SubmitButton>{m.account_2fa_verify()}</form.SubmitButton>
				</div>
			</form.Form>
		</form.AppForm>
	);
};

const SetupSteps = ({ onVerified, setup }: { onVerified: () => void; setup: Setup }) => (
	<div className="flex flex-col gap-5">
		<p className="max-w-prose text-sm text-pretty">{m.account_2fa_scan()}</p>
		<div className="flex flex-wrap items-center gap-5">
			<div className="rounded-lg border bg-white p-3">
				<QRCodeSVG size={132} value={setup.totpURI} />
			</div>
			<div className="flex flex-col gap-1">
				<span className="text-muted-foreground text-xs">{m.account_2fa_secret()}</span>
				<code className="bg-muted rounded-md px-2 py-1 text-sm break-all tabular-nums">{secretOf(setup.totpURI)}</code>
			</div>
		</div>
		<div className="flex flex-col gap-2">
			<span className="text-sm font-medium">{m.account_2fa_backup()}</span>
			<p className="text-muted-foreground max-w-prose text-sm text-pretty">{m.account_2fa_backup_hint()}</p>
			<ul className="bg-muted grid max-w-sm grid-cols-2 gap-1 rounded-md p-3 font-mono text-sm tabular-nums">
				{setup.backupCodes.map((code) => (
					<li key={code}>{code}</li>
				))}
			</ul>
		</div>
		<VerifyCode onVerified={onVerified} />
	</div>
);

export const TwoFactorPanel = () => {
	const { data, refetch } = authClient.useSession();
	const [setup, setSetup] = useState<Setup | null>(null);
	const enabled = Boolean((data?.user as { twoFactorEnabled?: boolean | null } | undefined)?.twoFactorEnabled);
	const enable = useMutation({
		mutationFn: (password: string) => unwrap(authClient.twoFactor.enable({ password })),
		onError: () => toast.error(m.account_2fa_error()),
		onSuccess: (result) => {
			if ("totpURI" in result) {
				setSetup(result);
			}
		},
	});
	const disable = useMutation({
		mutationFn: (password: string) => unwrap(authClient.twoFactor.disable({ password })),
		onError: () => toast.error(m.account_2fa_error()),
		onSuccess: async () => {
			toast.success(m.account_2fa_disabled());
			await refetch();
		},
	});
	const handleVerified = useCallback(async () => {
		toast.success(m.account_2fa_enabled());
		setSetup(null);
		await refetch();
	}, [refetch]);
	const handleEnable = useCallback((password: string) => enable.mutateAsync(password), [enable]);
	const handleDisable = useCallback((password: string) => disable.mutateAsync(password), [disable]);

	return (
		<AccountBlock description={m.account_2fa_description()} title={m.account_2fa_title()}>
			<div className="flex items-center gap-2">
				<Badge variant={enabled ? "default" : "secondary"}>{enabled ? m.account_2fa_on() : m.account_2fa_off()}</Badge>
			</div>
			{setup ? <SetupSteps onVerified={handleVerified} setup={setup} /> : null}
			{!(setup || enabled) && <PasswordConfirmForm onConfirm={handleEnable} submitLabel={m.account_2fa_enable()} />}
			{enabled && !setup ? (
				<PasswordConfirmForm onConfirm={handleDisable} submitLabel={m.account_2fa_disable()} variant="destructive" />
			) : null}
		</AccountBlock>
	);
};
