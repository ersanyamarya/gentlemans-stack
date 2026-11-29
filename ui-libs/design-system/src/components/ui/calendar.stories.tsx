import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Calendar } from "./calendar";

const meta = { component: Calendar, title: "Inputs/Calendar" } satisfies Meta<typeof Calendar>;

export default meta;

type Story = StoryObj<typeof meta>;

const Picker = () => {
	const [selected, setSelected] = useState<Date | undefined>(new Date(2026, 0, 15));

	return <Calendar defaultMonth={selected} mode="single" onSelect={setSelected} selected={selected} />;
};

export const Default: Story = { render: () => <Picker /> };
