import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionNav } from "./section-nav";

afterEach(cleanup);

const items = [
	{ id: "profile", label: "Profile" },
	{ id: "security", label: "Security" },
] as const;

describe("SectionNav", () => {
	it("marks the current section and reports a click", () => {
		const onValueChange = vi.fn();
		render(<SectionNav ariaLabel="Account sections" items={items} onValueChange={onValueChange} value="profile" />);

		expect(screen.getByRole("navigation", { name: "Account sections" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Profile" }).getAttribute("aria-current")).toBe("page");
		expect(screen.getByRole("button", { name: "Security" }).getAttribute("aria-current")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Security" }));
		expect(onValueChange).toHaveBeenCalledWith("security");
	});
});
