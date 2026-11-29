import { XIcon } from "lucide-react";
import { useCallback } from "react";
import { Badge } from "../ui/badge";

type RemovableBadgeProps = {
	disabled?: boolean;
	label: string;
	onRemove: (value: string) => void;
	/** `aria-label` prefix of the remove button, followed by the label. */
	removeLabel: string;
	value: string;
};

/** A chip with a small remove button; used for the picked options of `MultiSelectField` and the tags of `TagsField`. */
export const RemovableBadge = ({ disabled, label, onRemove, removeLabel, value }: RemovableBadgeProps) => {
	const handleRemove = useCallback(() => onRemove(value), [onRemove, value]);

	return (
		<Badge className="gap-1 pr-1" variant="secondary">
			{label}
			<button
				aria-label={`${removeLabel} ${label}`}
				className="rounded-full p-0.5 hover:bg-muted disabled:pointer-events-none"
				disabled={disabled}
				onClick={handleRemove}
				type="button"
			>
				<XIcon className="size-3" />
			</button>
		</Badge>
	);
};
