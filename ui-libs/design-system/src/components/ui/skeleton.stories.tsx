import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./skeleton";

const meta = { args: { className: "h-4 w-64" }, component: Skeleton, title: "Display/Skeleton" } satisfies Meta<typeof Skeleton>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
