import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, PlusIcon, XIcon } from "lucide-react";
import type { DragEvent, ReactNode } from "react";
import { useCallback, useRef } from "react";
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

/** Drag-to-reorder state: which row is being dragged, and what a drop on another row does. */
const useDragReorder = (move: (from: number, to: number) => void) => {
	const from = useRef<number | null>(null);
	const active = useCallback(() => from.current !== null, []);
	const onStart = useCallback((index: number) => {
		from.current = index;
	}, []);
	const onEnd = useCallback(() => {
		from.current = null;
	}, []);
	const onDrop = useCallback(
		(to: number) => {
			const start = from.current;
			from.current = null;
			if (start !== null && start !== to) {
				move(start, to);
			}
		},
		[move]
	);

	return { active, onDrop, onEnd, onStart };
};

type ArrayRowProps = {
	canDrag: boolean;
	canMove: boolean;
	canRemove: boolean;
	children: ReactNode;
	count: number;
	dragActive: () => boolean;
	dragLabel?: string;
	index: number;
	moveDownLabel: string;
	moveUpLabel: string;
	onDragEnd: () => void;
	onDragStart: (index: number) => void;
	onDrop: (index: number) => void;
	onMove: (from: number, to: number) => void;
	onRemove: (index: number) => void;
	removeLabel: string;
};

/** One row: an optional drag handle, the caller's content, move up/down and remove. It is also the drop target. */
const ArrayRow = ({
	canDrag,
	canMove,
	canRemove,
	children,
	count,
	dragActive,
	dragLabel,
	index,
	moveDownLabel,
	moveUpLabel,
	onDragEnd,
	onDragStart,
	onDrop,
	onMove,
	onRemove,
	removeLabel,
}: ArrayRowProps) => {
	const handleUp = useCallback(() => onMove(index, index - 1), [index, onMove]);
	const handleDown = useCallback(() => onMove(index, index + 1), [index, onMove]);
	const handleRemove = useCallback(() => onRemove(index), [index, onRemove]);
	const handleDragStart = useCallback(
		(event: DragEvent<HTMLElement>) => {
			onDragStart(index);
			event.dataTransfer.effectAllowed = "move";
			const row = event.currentTarget.closest("[data-slot=array-field-row]");
			if (row) {
				event.dataTransfer.setDragImage(row, 0, 0);
			}
		},
		[index, onDragStart]
	);
	const handleDragOver = useCallback(
		(event: DragEvent<HTMLElement>) => {
			if (dragActive()) {
				event.preventDefault();
			}
		},
		[dragActive]
	);
	const handleDrop = useCallback(
		(event: DragEvent<HTMLElement>) => {
			event.preventDefault();
			onDrop(index);
		},
		[index, onDrop]
	);

	return (
		<li>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: a pointer-only drop target; the arrow buttons are the keyboard path */}
			<div
				className="flex items-start gap-2"
				data-slot="array-field-row"
				onDragOver={canDrag ? handleDragOver : undefined}
				onDrop={canDrag ? handleDrop : undefined}
				role="presentation"
			>
				{canDrag ? (
					<button
						aria-label={dragLabel}
						className="text-muted-foreground mt-2 cursor-grab active:cursor-grabbing"
						draggable
						onDragEnd={onDragEnd}
						onDragStart={handleDragStart}
						tabIndex={-1}
						title={dragLabel}
						type="button"
					>
						<GripVerticalIcon aria-hidden className="size-4" />
					</button>
				) : null}
				<div className="min-w-0 flex-1">{children}</div>
				{canMove ? (
					<>
						<Button
							aria-label={`${moveUpLabel} ${index + 1}`}
							disabled={index === 0}
							onClick={handleUp}
							size="icon"
							type="button"
							variant="ghost"
						>
							<ArrowUpIcon />
						</Button>
						<Button
							aria-label={`${moveDownLabel} ${index + 1}`}
							disabled={index === count - 1}
							onClick={handleDown}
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
	);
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
	const handleAdd = useCallback(() => {
		keys.push(newKey());
		onAdd();
	}, [keys, onAdd]);
	const handleRemove = useCallback(
		(index: number) => {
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
	const drag = useDragReorder(move);

	const canMove = !disabled && reorderable && count > 1;

	return (
		<FieldSet data-invalid={error ? true : undefined} disabled={disabled}>
			<FieldLegend className={hideLabel ? "sr-only" : undefined} variant="label">
				{label}
			</FieldLegend>
			{description ? <FieldDescription>{description}</FieldDescription> : null}
			{count === 0 && emptyLabel ? <p className="text-muted-foreground text-sm">{emptyLabel}</p> : null}
			<ul className="flex flex-col gap-3">
				{keys.map((key, index) => (
					<ArrayRow
						canDrag={canMove && dragLabel !== undefined}
						canMove={canMove}
						canRemove={!disabled && count > min}
						count={count}
						dragActive={drag.active}
						dragLabel={dragLabel}
						index={index}
						key={key}
						moveDownLabel={moveDownLabel}
						moveUpLabel={moveUpLabel}
						onDragEnd={drag.onEnd}
						onDragStart={drag.onStart}
						onDrop={drag.onDrop}
						onMove={move}
						onRemove={handleRemove}
						removeLabel={removeLabel}
					>
						{children(index)}
					</ArrayRow>
				))}
			</ul>
			{error ? <FieldError>{error}</FieldError> : null}
			<div>
				<Button
					disabled={disabled || (max !== undefined && count >= max)}
					onClick={handleAdd}
					size="sm"
					type="button"
					variant="outline"
				>
					<PlusIcon />
					{addLabel}
				</Button>
			</div>
		</FieldSet>
	);
};
