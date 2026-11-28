export type AdminUser = { banned?: boolean | null; email: string; id: string; name: string; role?: string | null };

/** Props every per-user dialog takes. The menu owns which one is open. */
export type UserDialogProps = { onOpenChange: (open: boolean) => void; open: boolean; user: AdminUser };
