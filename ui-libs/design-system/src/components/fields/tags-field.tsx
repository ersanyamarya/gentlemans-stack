import { XIcon } from "lucide-react";
import { useCallback, useId, useState } from "react";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type TagsFieldProps = FieldBaseProps<string[]> & {
	/** Longest tag, in characters. */
	maxLength?: number;
	/** At most this many tags can be added. */
	max?: number;
	placeholder?: string;
	/** `aria-label` prefix of each tag's remove button, followed by the tag. */
	removeLabel: string;
	/** Offered while typing, through the browser's own `<datalist>`. */
	suggestions?: readonly string[];
};

type TagProps = { disabled?: boolean; onRemove: (tag: string) => void; removeLabel: string; tag: string };

const Tag = ({ disabled, onRemove, removeLabel, tag }: TagProps) => {
	const handleRemove = useCallback(() => onRemove(tag), [onRemove, tag]);

	return (
		<Badge className="gap-1 pr-1" variant="secondary">
			{tag}
			<button
				aria-label={`${removeLabel} ${tag}`}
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

/** Free-form tags: Enter or a comma adds the typed text, Backspace on an empty input removes the last tag. */
export const TagsField = ({
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	max,
	maxLength,
	name,
	onBlur,
	onChange,
	placeholder,
	removeLabel,
	suggestions,
	value,
}: TagsFieldProps) => {
	const [draft, setDraft] = useState("");
	const listId = useId();
	const full = max !== undefined && value.length >= max;

	const add = useCallback(
		(text: string) => {
			const tag = text.trim();
			if (tag && !full && !value.includes(tag)) {
				onChange([...value, tag]);
			}
			setDraft("");
		},
		[full, onChange, value]
	);
	const remove = useCallback((tag: string) => onChange(value.filter((v) => v !== tag)), [onChange, value]);
	const handleChange = useCallback(
		(event: React.ChangeEvent<HTMLInputElement>) => {
			const text = event.target.value;
			if (text.endsWith(",")) {
				add(text.slice(0, -1));
			} else {
				setDraft(text);
			}
		},
		[add]
	);
	const handleKeyDown = useCallback(
		(event: React.KeyboardEvent<HTMLInputElement>) => {
			if (event.key === "Enter") {
				event.preventDefault();
				add(draft);
			} else if (event.key === "Backspace" && draft === "" && value.length > 0) {
				onChange(value.slice(0, -1));
			}
		},
		[add, draft, onChange, value]
	);
	const handleBlur = useCallback(() => {
		add(draft);
		onBlur?.();
	}, [add, draft, onBlur]);

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) => (
				<div className="flex flex-col gap-2">
					<Input
						{...control}
						autoComplete="off"
						disabled={disabled || full}
						list={suggestions ? listId : undefined}
						maxLength={maxLength}
						name={name}
						onBlur={handleBlur}
						onChange={handleChange}
						onKeyDown={handleKeyDown}
						placeholder={placeholder}
						value={draft}
					/>
					{suggestions ? (
						<datalist id={listId}>
							{suggestions
								.filter((suggestion) => !value.includes(suggestion))
								.map((suggestion) => (
									<option key={suggestion} value={suggestion} />
								))}
						</datalist>
					) : null}
					{value.length > 0 ? (
						<div className="flex flex-wrap gap-1.5">
							{value.map((tag) => (
								<Tag disabled={disabled} key={tag} onRemove={remove} removeLabel={removeLabel} tag={tag} />
							))}
						</div>
					) : null}
				</div>
			)}
		</FieldShell>
	);
};
