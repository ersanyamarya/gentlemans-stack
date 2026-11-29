import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateField } from "./date-field";

afterEach(cleanup);

const formatDate = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
const dayButton = (date: Date) => document.querySelector(`[data-day="${date.toLocaleDateString()}"]`) as HTMLButtonElement;

describe("DateField", () => {
	it("shows the placeholder, then the formatted date", () => {
		render(<DateField formatDate={formatDate} label="Expires" onChange={vi.fn()} placeholder="Pick a day" value={undefined} />);
		expect(screen.getByLabelText("Expires").textContent).toContain("Pick a day");
		cleanup();
		render(
			<DateField
				formatDate={formatDate}
				label="Expires"
				onChange={vi.fn()}
				placeholder="Pick a day"
				value={new Date(2026, 0, 15)}
			/>
		);
		expect(screen.getByLabelText("Expires").textContent).toContain("2026-1-15");
	});

	it("reports a Date when a day is picked and closes the popover", async () => {
		const onChange = vi.fn();
		render(
			<DateField
				formatDate={formatDate}
				label="Expires"
				onChange={onChange}
				placeholder="Pick a day"
				value={new Date(2026, 0, 15)}
			/>
		);
		fireEvent.click(screen.getByLabelText("Expires"));
		await waitFor(() => expect(dayButton(new Date(2026, 0, 20))).toBeTruthy());
		fireEvent.click(dayButton(new Date(2026, 0, 20)));
		const picked = onChange.mock.calls[0]?.[0] as Date;
		expect(picked.getFullYear()).toBe(2026);
		expect(picked.getMonth()).toBe(0);
		expect(picked.getDate()).toBe(20);
		await waitFor(() => expect(document.querySelector("[data-day]")).toBeNull());
	});

	it("disables days outside fromDate and toDate", async () => {
		render(
			<DateField
				formatDate={formatDate}
				fromDate={new Date(2026, 0, 10)}
				label="Expires"
				onChange={vi.fn()}
				placeholder="Pick a day"
				toDate={new Date(2026, 0, 20)}
				value={new Date(2026, 0, 15)}
			/>
		);
		fireEvent.click(screen.getByLabelText("Expires"));
		await waitFor(() => expect(dayButton(new Date(2026, 0, 5))).toBeTruthy());
		expect(dayButton(new Date(2026, 0, 5)).disabled).toBe(true);
		expect(dayButton(new Date(2026, 0, 12)).disabled).toBe(false);
		expect(dayButton(new Date(2026, 0, 25)).disabled).toBe(true);
	});

	it("shows the error", () => {
		render(<DateField error="Pick a date" label="Expires" onChange={vi.fn()} placeholder="Pick a day" value={undefined} />);
		expect(screen.getByText("Pick a date")).toBeTruthy();
		expect(screen.getByLabelText("Expires").getAttribute("aria-invalid")).toBe("true");
	});
});
