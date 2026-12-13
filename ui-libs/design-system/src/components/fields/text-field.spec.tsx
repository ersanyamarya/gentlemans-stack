import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextField } from "./text-field";

afterEach(cleanup);

const COUNTER_PATTERN = / \/ /u;

describe("TextField", () => {
	it("labels the input and reports typed text", () => {
		const onChange = vi.fn();
		render(<TextField label="Name" onChange={onChange} value="" />);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
		expect(onChange).toHaveBeenCalledWith("Ada");
	});

	it("shows the error, marks the input invalid and links both", () => {
		render(<TextField description="Shown on invites" error="Required" label="Name" onChange={vi.fn()} value="" />);
		const input = screen.getByLabelText("Name");
		expect(screen.getByText("Required")).toBeTruthy();
		expect(input.getAttribute("aria-invalid")).toBe("true");
		const describedBy = input.getAttribute("aria-describedby") ?? "";
		expect(describedBy.split(" ")).toHaveLength(2);
	});

	it("keeps the label for assistive tech when hideLabel is set", () => {
		render(<TextField hideLabel label="Filter" onChange={vi.fn()} value="" />);
		expect(screen.getByLabelText("Filter").tagName).toBe("INPUT");
	});

	it("switches to a textarea above maxLength 200 and not at 200", () => {
		render(<TextField label="Short" maxLength={200} onChange={vi.fn()} value="" />);
		render(<TextField label="Long" maxLength={201} onChange={vi.fn()} value="" />);
		expect(screen.getByLabelText("Short").tagName).toBe("INPUT");
		expect(screen.getByLabelText("Long").tagName).toBe("TEXTAREA");
	});

	it("keeps an email single-line even above maxLength 200", () => {
		render(<TextField label="Email" maxLength={254} onChange={vi.fn()} type="email" value="" />);
		expect(screen.getByLabelText("Email").tagName).toBe("INPUT");
	});

	it("lets multiline force either control", () => {
		render(<TextField label="Forced" multiline onChange={vi.fn()} value="" />);
		render(<TextField label="Single" maxLength={500} multiline={false} onChange={vi.fn()} value="" />);
		expect(screen.getByLabelText("Forced").tagName).toBe("TEXTAREA");
		expect(screen.getByLabelText("Single").tagName).toBe("INPUT");
	});

	it("calls onBlur and honours disabled", () => {
		const onBlur = vi.fn();
		render(<TextField disabled label="Name" onBlur={onBlur} onChange={vi.fn()} value="" />);
		const input = screen.getByLabelText("Name") as HTMLInputElement;
		expect(input.disabled).toBe(true);
		fireEvent.blur(input);
		expect(onBlur).toHaveBeenCalledTimes(1);
	});

	it("shows the length out of maxLength and links it to the input", () => {
		render(<TextField counter label="Bio" maxLength={280} onChange={vi.fn()} value="hello" />);
		const counter = screen.getByText("5 / 280");
		expect(screen.getByLabelText("Bio").getAttribute("aria-describedby")).toContain(counter.id);
	});

	it("shows no counter without the prop or without maxLength", () => {
		render(<TextField label="A" maxLength={10} onChange={vi.fn()} value="x" />);
		render(<TextField counter label="B" onChange={vi.fn()} value="x" />);
		expect(screen.queryByText(COUNTER_PATTERN)).toBeNull();
	});
});
