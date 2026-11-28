import { toast } from "@gentlemans-stack/design-system";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { m } from "../../paraglide/messages.js";

export const USERS_KEY = ["admin", "users"];

type AdminActionParams<V> = { mutationFn: (values: V) => Promise<unknown>; onDone: () => void; success: string };

/** A mutation that toasts the outcome, closes its dialog and refreshes the users list. */
export const useAdminAction = <V>({ mutationFn, onDone, success }: AdminActionParams<V>) => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn,
		onError: () => toast.error(m.admin_action_error()),
		onSuccess: async () => {
			toast.success(success);
			onDone();
			await queryClient.invalidateQueries({ queryKey: USERS_KEY });
		},
	});
};
