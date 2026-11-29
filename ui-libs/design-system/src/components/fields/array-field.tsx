import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, PlusIcon, XIcon } from "lucide-react";
import { type DragEvent, type ReactNode, useCallback, useRef } from "react";
import { Button } from "../ui/button";
import { FieldDescription, FieldError, FieldLegend, FieldSet } from "../ui/field";

export type ArrayFieldProps = {
	addLabel: string;
	/** Renders row `index`: the caller owns what a row contains (one input, or several for object rows). */
	children: (index: number) => ReactNode;
	count: number;
	description?: string;
	disabled?: boolean;
	/** `title` of the drag handle shown with `reorderable`. Without it no handle is shown (the arrows still work). */
	dragLabel?: string;
	/** Shown when there are no rows. */
	emptyLabel?: string;
	error?: string;
	hideLabel?: boolean;
	label: string;
	/** Add is disabled at this many rows. */
	max?: number;
	/** Remove is disabled at this many rows. */
	min?: number;
	moveDownLabel: string;
	moveUpLabel: string;
	onAdd: () => void;
	onMove: (from: number, to: number) => void;
	onRemove: (index: number) => void;
	removeLabel: string;
	/** Show the move up/down buttons (default true; they only appear with two or more rows). */
	reorderable?: boolean;
};

let nextKey = 0;
const newKey = () => {
	nextKey += 1;
	return `row-${nextKey}`;
};

/**
 * One stable key per row, kept in step with add, remove and move, so a row keeps its identity (focus, internal state) when
 * its neighbours change. The caller never sees or supplies keys.
 */
const useRowKeys = (count: number) => {
	const keys = useRef<string[]>([]);

	while (keys.current.length < count) {
		keys.current.push(newKey());
	}
	keys.current.length = count;

	return keys.current;
};

/** A list of rows with add, remove and reorder, laid out with shadcn `FieldSet`. Rows are whatever `children(index)` renders. */
export const ArrayField = ({
	addLabel,
	children,
	count,
	description,
	disabled,
	dragLabel,
	emptyLabel,
	error,
	hideLabel,
	label,
	max,
	min = 0,
	moveDownLabel,
	moveUpLabel,
	onAdd,
	onMove,
	onRemove,
	removeLabel,
	reorderable = true,
}: ArrayFieldProps) => {
	const keys = useRowKeys(count);
	const dragFrom = useRef<number | null>(null);

	const handleAdd = useCallback(() => {
		keys.push(newKey());
		onAdd();
	}, [keys, onAdd]);
	const handleRemove = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const index = Number(event.currentTarget.dataset.index);
			keys.splice(index, 1);
			onRemove(index);
		},
		[keys, onRemove]
	);
	const move = useCallback(
		(from: number, to: number) => {
			keys.splice(to, 0, ...keys.splice(from, 1));
			onMove(from, to);
		},
		[keys, onMove]
	);
	const handleMove = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			const from = Number(event.currentTarget.dataset.index);
			move(from, from + Number(event.currentTarget.dataset.step));
		},
		[move]
	);
	const handleDragStart = useCallback((event: DragEvent<HTMLElement>) => {
		dragFrom.current = Number(event.currentTarget.dataset.index);
		event.dataTransfer.effectAllowed = "move";
		const row = event.currentTarget.closest("[data-slot=array-field-row]");
		if (row) {
			event.dataTransfer.setDragImage(row, 0, 0);
		}
	}, []);
	const handleDragOver = useCallback((event: DragEvent<HTMLElement>) => {
		if (dragFrom.current !== null) {
			event.preventDefault();
		}
	}, []);
	const handleDrop = useCallback(
		(event: DragEvent<HTMLElement>) => {
			event.preventDefault();
			const from = dragFrom.current;
			dragFrom.current = null;
			const to = Number(event.currentTarget.dataset.index);
			if (from !== null && from !== to) {
				move(from, to);
			}
		},
		[move]
	);
	const handleDragEnd = useCallback(() => {
		dragFrom.current = null;
	}, []);

	const canAdd = !disabled && (max === undefined || count < max);
	const canRemove = !disabled && count > min;
	const canMove = !disabled && reorderable && count > 1;
	const canDrag = canMove && dragLabel !== undefined;

	return (
		<FieldSet data-invalid={error ? true : undefined} disabled={disabled}>
			<FieldLegend className={hideLabel ? "sr-only" : undefined} variant="label">
				{label}
			</FieldLegend>
			{description ? <FieldDescription>{description}</FieldDescription> : null}
			{count === 0 && emptyLabel ? <p className="text-muted-foreground text-sm">{emptyLabel}</p> : null}
			<ul className="flex flex-col gap-3">
				{keys.map((key, index) => (
					<li key={key}>
						{/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer-only drop target; the arrow buttons are the keyboard path */}
						<div
							className="flex items-start gap-2"
							data-index={index}
							data-slot="array-field-row"
							onDragOver={canDrag ? handleDragOver : undefined}
							onDrop={canDrag ? handleDrop : undefined}
							role="presentation"
						>
							{canDrag ? (
								<button
									aria-label={dragLabel}
									className="mt-2 cursor-grab text-muted-foreground active:cursor-grabbing"
									data-index={index}
									draggable
									onDragEnd={handleDragEnd}
									onDragStart={handleDragStart}
									tabIndex={-1}
									title={dragLabel}
									type="button"
								>
									<GripVerticalIcon aria-hidden className="size-4" />
								</button>
							) : null}
							<div className="min-w-0 flex-1">{children(index)}</div>
							{canMove ? (
								<>
									<Button
										aria-label={`${moveUpLabel} ${index + 1}`}
										data-index={index}
										data-step={-1}
										disabled={index === 0}
										onClick={handleMove}
										size="icon"
										type="button"
										variant="ghost"
									>
										<ArrowUpIcon />
									</Button>
									<Button
										aria-label={`${moveDownLabel} ${index + 1}`}
										data-index={index}
										data-step={1}
										disabled={index === count - 1}
										onClick={handleMove}
										size="icon"
										type="button"
										variant="ghost"
									>
										<ArrowDownIcon />
									</Button>
								</>
							) : null}
							<Button
								aria-label={`${removeLabel} ${index + 1}`}
								data-index={index}
								disabled={!canRemove}
								onClick={handleRemove}
								size="icon"
								type="button"
								variant="ghost"
							>
								<XIcon />
							</Button>
						</div>
					</li>
				))}
			</ul>
			{error ? <FieldError>{error}</FieldError> : null}
			<div>
				<Button disabled={!canAdd} onClick={handleAdd} size="sm" type="button" variant="outline">
					<PlusIcon />
					{addLabel}
				</Button>
			</div>
		</FieldSet>
	);
};
