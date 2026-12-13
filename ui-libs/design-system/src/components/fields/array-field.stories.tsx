import type { Meta, StoryObj } from "@storybook/react-vite";
import { useCallback, useState } from "react";
import type { ArrayFieldProps } from "./array-field";
import { ArrayField } from "./array-field";
import { TextField } from "./text-field";

const meta = {
	args: {
		addLabel: "Add email",
		children: () => null,
		count: 0,
		description: "Up to five addresses.",
		label: "Emails",
		moveDownLabel: "Move down",
		moveUpLabel: "Move up",
		onAdd: () => undefined,
		onMove: () => undefined,
		onRemove: () => undefined,
		removeLabel: "Remove",
	},
	component: ArrayField,
	title: "Inputs/ArrayField",
} satisfies Meta<typeof ArrayField>;

export default meta;

type Story = StoryObj<typeof meta>;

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

const Row = ({ index, setAt, value }: { index: number; setAt: (index: number, value: string) => void; value: string }) => {
	const handleChange = useCallback((next: string) => setAt(index, next), [index, setAt]);

	return <TextField hideLabel label={`Email ${index + 1}`} onChange={handleChange} value={value} />;
};

const Controlled = (args: ArrayFieldProps) => {
	const { items, onAdd, onMove, onRemove, setAt } = useList(["ada@example.com", "grace@example.com"]);

	return (
		<div className="w-96">
			<ArrayField {...args} count={items.length} onAdd={onAdd} onMove={onMove} onRemove={onRemove}>
				{(index) => <Row index={index} setAt={setAt} value={items[index] ?? ""} />}
			</ArrayField>
		</div>
	);
};

const render = (args: ArrayFieldProps) => <Controlled {...args} />;

export const Default: Story = { render };
export const MinMax: Story = { args: { max: 3, min: 1 }, render };
export const Draggable: Story = { args: { dragLabel: "Drag to reorder" }, render };
export const NotReorderable: Story = { args: { reorderable: false }, render };
export const Invalid: Story = { args: { error: "Add at least one email." }, render };
export const Disabled: Story = { args: { disabled: true }, render };
