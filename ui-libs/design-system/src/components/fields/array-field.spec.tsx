import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArrayFieldProps } from "./array-field";
import { ArrayField } from "./array-field";

afterEach(cleanup);

const labels = { addLabel: "Add item", label: "Items", moveDownLabel: "Move down", moveUpLabel: "Move up", removeLabel: "Remove" };

const useList = (initial: string[]) => {
	const [items, setItems] = useState(initial);
	const onAdd = useCallback(() => setItems((previous) => [...previous, ""]), []);
	const onMove = useCallback((from: number, to: number) => {
		setItems((previous) => {
			const next = [...previous];
			next.splice(to, 0, ...next.splice(from, 1));
			return next;
		});
	}, []);
	const onRemove = useCallback((index: number) => setItems((previous) => previous.filter((_, i) => i !== index)), []);
	const setAt = useCallback(
		(index: number, value: string) => setItems((previous) => previous.map((item, i) => (i === index ? value : item))),
		[]
	);
	return { items, onAdd, onMove, onRemove, setAt };
};

/** A list of plain strings kept in state, rows are uncontrolled inputs so a row's identity shows in its typed text. */
const List = (props: Partial<ArrayFieldProps> & { initial?: string[] }) => {
	const { items, onAdd, onMove, onRemove } = useList(props.initial ?? ["a", "b", "c"]);

	return (
		<ArrayField {...labels} {...props} count={items.length} onAdd={onAdd} onMove={onMove} onRemove={onRemove}>
			{(index) => <input aria-label={`Row ${index + 1}`} defaultValue={items[index]} />}
		</ArrayField>
	);
};

const values = () => screen.getAllByRole<HTMLInputElement>("textbox").map((input) => input.value);

describe("ArrayField", () => {
	it("adds a row", () => {
		render(<List />);
		fireEvent.click(screen.getByRole("button", { name: "Add item" }));
		expect(values()).toEqual(["a", "b", "c", ""]);
	});

	it("removes the chosen row and keeps the others' values", () => {
		render(<List />);
		fireEvent.click(screen.getByRole("button", { name: "Remove 2" }));
		expect(values()).toEqual(["a", "c"]);
	});

	it("moves a row up and down, and each row keeps its own typed text", () => {
		render(<List />);
		fireEvent.change(screen.getByLabelText("Row 1"), { target: { value: "typed" } });
		fireEvent.click(screen.getByRole("button", { name: "Move down 1" }));
		expect(values()).toEqual(["b", "typed", "c"]);
		fireEvent.click(screen.getByRole("button", { name: "Move up 3" }));
		expect(values()).toEqual(["b", "c", "typed"]);
	});

	it("stops at the ends and at min and max", () => {
		render(<List initial={["a", "b"]} max={2} min={2} />);
		expect(screen.getByRole("button", { name: "Move up 1" }).hasAttribute("disabled")).toBe(true);
		expect(screen.getByRole("button", { name: "Move down 2" }).hasAttribute("disabled")).toBe(true);
		expect(screen.getByRole("button", { name: "Add item" }).hasAttribute("disabled")).toBe(true);
		expect(screen.getByRole("button", { name: "Remove 1" }).hasAttribute("disabled")).toBe(true);
	});

	it("hides the move buttons for a single row or when reorderable is off", () => {
		const { rerender } = render(<List initial={["a"]} />);
		expect(screen.queryByRole("button", { name: "Move up 1" })).toBeNull();
		rerender(<List initial={["a", "b"]} reorderable={false} />);
		expect(screen.queryByRole("button", { name: "Move up 1" })).toBeNull();
	});

	it("shows the empty text and the error", () => {
		render(<List emptyLabel="Nothing yet" error="Add at least one" initial={[]} />);
		expect(screen.getByText("Nothing yet")).toBeTruthy();
		expect(screen.getByText("Add at least one")).toBeTruthy();
	});

	it("calls the handlers it is given", () => {
		const onAdd = vi.fn();
		render(
			<ArrayField {...labels} count={0} onAdd={onAdd} onMove={vi.fn()} onRemove={vi.fn()}>
				{() => null}
			</ArrayField>
		);
		fireEvent.click(screen.getByRole("button", { name: "Add item" }));
		expect(onAdd).toHaveBeenCalledTimes(1);
	});

	describe("drag handle", () => {
		const handles = () => screen.getAllByRole("button", { name: "Drag to reorder" });
		const drag = (from: number, to: number) => {
			const dataTransfer = { effectAllowed: "", setDragImage: vi.fn() };
			fireEvent.dragStart(handles()[from] as HTMLElement, { dataTransfer });
			const row = document.querySelectorAll("[data-slot=array-field-row]")[to] as HTMLElement;
			fireEvent.dragOver(row, { dataTransfer });
			fireEvent.drop(row, { dataTransfer });
		};

		it("moves a row to where it is dropped, and the buttons still work", () => {
			render(<List dragLabel="Drag to reorder" />);
			drag(0, 2);
			expect(values()).toEqual(["b", "c", "a"]);
			fireEvent.click(screen.getByRole("button", { name: "Move up 3" }));
			expect(values()).toEqual(["b", "a", "c"]);
		});

		it("shows no handle without dragLabel, when not reorderable or with one row", () => {
			render(<List />);
			expect(screen.queryAllByRole("button", { name: "Drag to reorder" })).toHaveLength(0);
			cleanup();
			render(<List dragLabel="Drag to reorder" reorderable={false} />);
			expect(screen.queryAllByRole("button", { name: "Drag to reorder" })).toHaveLength(0);
			cleanup();
			render(<List dragLabel="Drag to reorder" initial={["a"]} />);
			expect(screen.queryAllByRole("button", { name: "Drag to reorder" })).toHaveLength(0);
		});
	});
});
