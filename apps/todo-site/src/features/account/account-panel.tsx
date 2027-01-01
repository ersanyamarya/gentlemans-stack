import { Button, Input, Label } from "@gentlemans-stack/design-system";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { m } from "../../paraglide/messages.js";
import { getLocale } from "../../paraglide/runtime.js";
import type { WorkspaceOutcome } from "./account-api";
import type { AccountFlow, AccountIntent, AccountStep, DeletedStep, ReviewStep } from "./account-flow";
import type { FailureReason } from "./failure";
import { reasonOf } from "./failure";
import type { Provider } from "./firebase-sign-in";

const FAILURES: Record<FailureReason, () => string> = {
	appleFailed: m.failure_apple,
	disabled: m.failure_disabled,
	freshSignIn: m.failure_fresh_sign_in,
	generic: m.failure_generic,
	linkedElsewhere: m.failure_linked_elsewhere,
	linkExpired: m.failure_link_expired,
	newOwner: m.failure_new_owner,
	noAccount: m.failure_no_account,
	notRestorable: m.failure_not_restorable,
	offline: m.failure_offline,
	otherMethod: m.failure_other_method,
	popupBlocked: m.failure_popup_blocked,
	refused: m.failure_refused,
	tooMany: m.failure_too_many,
	unavailable: m.failure_unavailable,
	userMismatch: m.failure_user_mismatch,
	wrongCredentials: m.failure_wrong_credentials,
};

/** These end what the page knows about the person, so it starts again at the sign-in form. */
const NEEDS_SIGN_IN: FailureReason[] = ["freshSignIn", "linkExpired"];

const OUTCOMES: Record<WorkspaceOutcome, () => string> = {
	deleted: m.outcome_deleted,
	left: m.outcome_left,
	new_owner_required: m.outcome_new_owner,
};

const formatDate = (iso: string) => new Intl.DateTimeFormat(getLocale(), { dateStyle: "long" }).format(new Date(iso));

type Run = (action: () => Promise<AccountStep>) => Promise<void>;

const SignInForm = ({ busy, flow, intent, run }: { busy: boolean; flow: AccountFlow; intent: AccountIntent; run: Run }) => {
	// The page is prerendered: until it is interactive, a submit would put the password in the address.
	const [ready, setReady] = useState(false);
	useEffect(() => {
		flow.firebase.prepare();
		setReady(true);
	}, [flow]);
	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const data = new FormData(event.currentTarget);
		const credentials = { email: String(data.get("email")), method: "password" as const, password: String(data.get("password")) };
		void run(() => flow.signIn(intent, credentials));
	};
	const popup = (method: Provider) => void run(() => flow.signIn(intent, { method }));
	return (
		<form className="flex max-w-sm flex-col gap-4" method="post" onSubmit={submit}>
			{flow.firebase.hasProviders ? (
				<div className="flex flex-col gap-2">
					<Button disabled={busy || !ready} onClick={() => popup("google")} type="button" variant="outline">
						{m.account_google()}
					</Button>
					<Button disabled={busy || !ready} onClick={() => popup("apple")} type="button" variant="outline">
						{m.account_apple()}
					</Button>
				</div>
			) : null}
			<div className="flex flex-col gap-2">
				<Label htmlFor="email">{m.account_email()}</Label>
				<Input autoComplete="username" id="email" name="email" required type="email" />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password">{m.account_password()}</Label>
				<Input autoComplete="current-password" id="password" name="password" required type="password" />
			</div>
			<Button disabled={busy || !ready} type="submit">
				{m.account_sign_in()}
			</Button>
			{flow.firebase.hasProviders ? null : <p className="text-muted-foreground text-sm">{m.account_password_only()}</p>}
		</form>
	);
};

const Review = ({
	busy,
	cancel,
	flow,
	run,
	step,
}: {
	busy: boolean;
	cancel: () => void;
	flow: AccountFlow;
	run: Run;
	step: ReviewStep;
}) => {
	const { restoreDays, workspaces } = step.preview;
	const blocked = workspaces.some(({ outcome }) => outcome === "new_owner_required");
	return (
		<div className="flex flex-col gap-4">
			<p>{restoreDays > 0 ? m.delete_restorable({ days: restoreDays }) : m.delete_immediate()}</p>
			{workspaces.length > 0 ? (
				<ul className="flex flex-col gap-2">
					{workspaces.map(({ id, name, outcome }) => (
						<li className="rounded-md border p-3" key={id}>
							<span className="font-medium">{name}</span>
							<span className="text-muted-foreground block text-sm">{OUTCOMES[outcome]()}</span>
						</li>
					))}
				</ul>
			) : null}
			{blocked ? <p className="font-medium">{m.delete_blocked()}</p> : null}
			{step.usesApple && flow.firebase.hasProviders && !blocked ? <p>{m.delete_apple_hint()}</p> : null}
			<div className="flex flex-wrap gap-3">
				<Button disabled={busy || blocked} onClick={() => void run(() => flow.remove(step))} variant="destructive">
					{step.usesApple && flow.firebase.hasProviders ? m.delete_confirm_apple() : m.delete_confirm()}
				</Button>
				<Button disabled={busy} onClick={cancel} variant="outline">
					{m.account_cancel()}
				</Button>
			</div>
		</div>
	);
};

const Deleted = ({ busy, flow, run, step }: { busy: boolean; flow: AccountFlow; run: Run; step: DeletedStep }) => {
	const { appleAccess, deletedAt, purgeAt, restoreToken } = step.account;
	const pending = appleAccess === "pending";
	return (
		<div className="flex flex-col items-start gap-4">
			<p className="font-medium">{m.deleted_on({ date: formatDate(deletedAt) })}</p>
			<p>{restoreToken ? m.deleted_until({ date: formatDate(purgeAt) }) : m.deleted_final()}</p>
			{pending ? <p>{m.apple_pending()}</p> : null}
			{appleAccess === "revoked" ? <p>{m.apple_revoked()}</p> : null}
			{pending && restoreToken && flow.firebase.hasProviders ? (
				<Button disabled={busy} onClick={() => void run(() => flow.revokeApple(step, restoreToken))} variant="outline">
					{m.apple_revoke()}
				</Button>
			) : null}
			{restoreToken ? (
				<Button disabled={busy} onClick={() => void run(() => flow.restore(restoreToken))}>
					{m.restore_confirm()}
				</Button>
			) : null}
		</div>
	);
};

export const AccountPanel = ({ flow, intent }: { flow: AccountFlow; intent: AccountIntent }) => {
	const [step, setStep] = useState<AccountStep>({ name: "signIn" });
	const [failure, setFailure] = useState<FailureReason>();
	const [busy, setBusy] = useState(false);

	const run: Run = async (action) => {
		setBusy(true);
		setFailure(undefined);
		try {
			setStep(await action());
		} catch (error) {
			const reason = reasonOf(error);
			setFailure(reason);
			if (NEEDS_SIGN_IN.includes(reason)) {
				setStep({ name: "signIn" });
			}
		} finally {
			setBusy(false);
		}
	};

	const cancel = () => {
		if (step.name === "review") {
			void flow.signOut(step.token);
		}
		setFailure(undefined);
		setStep({ name: "signIn" });
	};

	return (
		<div className="flex flex-col gap-4">
			{failure ? (
				<p className="text-destructive" role="alert">
					{FAILURES[failure]()}
				</p>
			) : null}
			<div aria-live="polite">
				{step.name === "signIn" ? <SignInForm busy={busy} flow={flow} intent={intent} run={run} /> : null}
				{step.name === "review" ? <Review busy={busy} cancel={cancel} flow={flow} run={run} step={step} /> : null}
				{step.name === "deleted" ? <Deleted busy={busy} flow={flow} run={run} step={step} /> : null}
				{step.name === "active" ? <p>{m.restore_not_needed()}</p> : null}
				{step.name === "restored" ? (
					<div className="flex flex-col gap-2">
						<p className="font-medium">{m.restore_done()}</p>
						{step.missingWorkspaces.length > 0 ? <p>{m.restore_missing({ names: step.missingWorkspaces.join(", ") })}</p> : null}
					</div>
				) : null}
			</div>
		</div>
	);
};
