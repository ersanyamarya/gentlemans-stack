export const PageHeader = ({ description, title }: { description?: string; title: string }) => (
	<div className="flex flex-col gap-1">
		<h1 className="text-balance font-semibold text-3xl tracking-tight">{title}</h1>
		{description ? <p className="max-w-xl text-pretty text-muted-foreground text-sm">{description}</p> : null}
	</div>
);
