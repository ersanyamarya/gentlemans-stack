import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

afterEach(cleanup);

describe("EmptyState", () => {
	it("renders the title, description and action", () => {
		render(<EmptyState action={<button type="button">Invite</button>} description="Invite someone." title="No members" />);
		expect(screen.getByText("No members")).toBeTruthy();
		expect(screen.getByText("Invite someone.")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Invite" })).toBeTruthy();
	});

	it("renders only the title when that is all it gets", () => {
		const { container } = render(<EmptyState title="Nothing here" />);
		expect(container.querySelectorAll("p")).toHaveLength(1);
	});
});
