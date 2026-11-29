import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateTimeField } from "./date-time-field";

afterEach(cleanup);

const dayButton = (date: Date) => document.querySelector(`[data-day="${date.toLocaleDateString()}"]`) as HTMLButtonElement;

const renderField = (value: Date | undefined, onChange = vi.fn()) =>
	render(<DateTimeField label="Ends" onChange={onChange} placeholder="Pick a day" timeLabel="Time" value={value} />);

describe("DateTimeField", () => {
	it("combines a picked day with the default 00:00 time", async () => {
		const onChange = vi.fn();
		renderField(new Date(2026, 0, 15, 0, 0), onChange);
		fireEvent.click(screen.getByLabelText("Ends"));
		await waitFor(() => expect(dayButton(new Date(2026, 0, 20))).toBeTruthy());
		fireEvent.click(dayButton(new Date(2026, 0, 20)));
		const picked = onChange.mock.calls[0]?.[0] as Date;
		expect([picked.getDate(), picked.getHours(), picked.getMinutes()]).toEqual([20, 0, 0]);
	});

	it("keeps the chosen time when the day changes", async () => {
		const onChange = vi.fn();
		renderField(new Date(2026, 0, 15, 9, 30), onChange);
		fireEvent.click(screen.getByLabelText("Ends"));
		await waitFor(() => expect(dayButton(new Date(2026, 0, 20))).toBeTruthy());
		fireEvent.click(dayButton(new Date(2026, 0, 20)));
		const picked = onChange.mock.calls[0]?.[0] as Date;
		expect([picked.getDate(), picked.getHours(), picked.getMinutes()]).toEqual([20, 9, 30]);
	});

	it("emits one combined Date when the time changes", () => {
		const onChange = vi.fn();
		renderField(new Date(2026, 0, 15, 9, 30), onChange);
		fireEvent.change(screen.getByLabelText("Time"), { target: { value: "17:45" } });
		const picked = onChange.mock.calls[0]?.[0] as Date;
		expect([picked.getDate(), picked.getHours(), picked.getMinutes()]).toEqual([15, 17, 45]);
	});

	it("clears to undefined when the chosen day is picked again", async () => {
		const onChange = vi.fn();
		renderField(new Date(2026, 0, 15, 9, 30), onChange);
		fireEvent.click(screen.getByLabelText("Ends"));
		await waitFor(() => expect(dayButton(new Date(2026, 0, 15))).toBeTruthy());
		fireEvent.click(dayButton(new Date(2026, 0, 15)));
		expect(onChange).toHaveBeenCalledWith(undefined);
	});
});
