import type { Workspace } from "@gentlemans-stack/workspace-model";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { iamOrpc } from "../../lib/iam-orpc";

export const ACTIVE_WORKSPACE_KEY = "gentlemans-stack:active-workspace";

type ActiveWorkspaceValue = {
	/** The workspace every workspace-scoped call is made for; null while loading or when the user has none. */
	active: Workspace | null;
	isLoading: boolean;
	setActiveId: (id: string) => void;
	workspaces: Workspace[];
};

const ActiveWorkspaceContext = createContext<ActiveWorkspaceValue | null>(null);

const readStoredId = () => {
	try {
		return window.localStorage.getItem(ACTIVE_WORKSPACE_KEY);
	} catch {
		// A blocked localStorage only means the choice is not remembered.
		return null;
	}
};

/** Holds the active workspace id in localStorage and checks it against the caller's workspaces, falling back to the first. */
export const ActiveWorkspaceProvider = ({ children }: { children: ReactNode }) => {
	const { data, isLoading } = useQuery(iamOrpc.workspaces.listMine.queryOptions());
	const [storedId, setStoredId] = useState<string | null>(null);

	// Read after mount, so the server and the first client render agree.
	useEffect(() => setStoredId(readStoredId()), []);

	const setActiveId = useCallback((id: string) => {
		setStoredId(id);
		try {
			window.localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
		} catch {
			// Not remembered across reloads; the choice still applies for this page.
		}
	}, []);

	const value = useMemo<ActiveWorkspaceValue>(() => {
		const workspaces = data ?? [];
		return {
			active: workspaces.find((workspace) => workspace.id === storedId) ?? workspaces[0] ?? null,
			isLoading,
			setActiveId,
			workspaces,
		};
	}, [data, isLoading, setActiveId, storedId]);

	return <ActiveWorkspaceContext.Provider value={value}>{children}</ActiveWorkspaceContext.Provider>;
};

export const useActiveWorkspace = () => {
	const value = useContext(ActiveWorkspaceContext);
	if (!value) {
		throw new Error("useActiveWorkspace must be used inside ActiveWorkspaceProvider");
	}
	return value;
};
