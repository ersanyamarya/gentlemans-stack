import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";

const meta = { args: { children: "Email address" }, component: Label, title: "Label" } satisfies Meta<typeof Label>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
