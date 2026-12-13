export const PageHeader = ({ description, title }: { description?: string; title: string }) => (
	<div className="flex flex-col gap-1">
		<h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
		{description ? <p className="text-muted-foreground max-w-xl text-sm text-pretty">{description}</p> : null}
	</div>
);
