import { Separator } from "@gentlemans-stack/design-system";
import type { ReactNode } from "react";
import { Children, isValidElement } from "react";

/** One titled block of an account section. Several stack with a rule between them. */
export const AccountBlock = ({ children, description, title }: { children: ReactNode; description?: string; title: string }) => (
	<section className="flex flex-col gap-4">
		<div className="flex flex-col gap-1">
			<h3 className="font-medium">{title}</h3>
			{description ? <p className="text-muted-foreground max-w-prose text-sm text-pretty">{description}</p> : null}
		</div>
		{children}
	</section>
);

/** The blocks of a section, divided by a hairline. */
export const AccountBlocks = ({ children }: { children: ReactNode }) => (
	<div className="flex max-w-xl flex-col gap-8">
		{Children.toArray(children).map((child, index) => (
			<div className="flex flex-col gap-8" key={isValidElement(child) ? child.key : index}>
				{index > 0 ? <Separator /> : null}
				{child}
			</div>
		))}
	</div>
);
