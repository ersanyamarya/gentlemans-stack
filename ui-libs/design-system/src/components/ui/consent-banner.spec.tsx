import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsentItem } from "./consent-banner";
import { ConsentBanner, openConsentSettings } from "./consent-banner";

const KEY = "consent";
const ANALYTICS: ConsentItem = { description: "Counts visits.", id: "analytics", title: "Analytics" };
const SESSION: ConsentItem = { id: "session", required: true, title: "Sign-in" };
const VIDEO: ConsentItem = { id: "video", title: "Videos" };

const onChange = vi.fn();

const banner = (items: ConsentItem[]) => (
	<ConsentBanner
		acceptAllLabel="Accept all"
		description="Why we ask."
		items={items}
		onChange={onChange}
		rejectAllLabel="Reject all"
		saveSelectionLabel="Save selection"
		storageKey={KEY}
		title="Cookies"
	/>
);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const shown = () => screen.queryByRole("region", { name: "Cookies" }) !== null;
const stored = () => JSON.parse(window.localStorage.getItem(KEY) ?? "null");

beforeEach(() => {
	window.localStorage.clear();
	onChange.mockClear();
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("ConsentBanner", () => {
	it("renders nothing on the server", () => {
		expect(renderToString(banner([ANALYTICS]))).toBe("");
	});

	it("asks on a first visit and reports only what is required, without taking the focus", () => {
		render(banner([SESSION, ANALYTICS]));

		expect(shown()).toBe(true);
		expect(onChange.mock.calls).toEqual([[["session"]]]);
		expect(document.activeElement).toBe(document.body);
	});

	it("accepts all, remembers it and reports it again on the next load", () => {
		render(banner([SESSION, ANALYTICS]));
		click("Accept all");

		expect(shown()).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(["session", "analytics"]);

		cleanup();
		onChange.mockClear();
		render(banner([SESSION, ANALYTICS]));

		expect(shown()).toBe(false);
		expect(onChange.mock.calls).toEqual([[["session", "analytics"]]]);
	});

	it("rejects all and does not ask again", () => {
		render(banner([ANALYTICS]));
		click("Reject all");

		expect(onChange).toHaveBeenLastCalledWith([]);
		expect(stored()).toEqual({ accepted: [], asked: ["analytics"] });

		cleanup();
		render(banner([ANALYTICS]));
		expect(shown()).toBe(false);
	});

	it("offers both answers the same way", () => {
		render(banner([ANALYTICS]));

		const [reject, accept] = ["Reject all", "Accept all"].map((name) => screen.getByRole("button", { name }));
		expect(reject?.className).toBe(accept?.className);
	});

	it("has no checkboxes with a single optional item, but says what it is", () => {
		render(banner([SESSION, ANALYTICS]));

		expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
		expect(screen.queryByRole("button", { name: "Save selection" })).toBeNull();
		expect(screen.getByText("Counts visits.")).toBeTruthy();
	});

	it("saves a selection when there are several optional items", () => {
		render(banner([SESSION, ANALYTICS, VIDEO]));

		const required = screen.getByRole<HTMLButtonElement>("checkbox", { name: "Sign-in" });
		expect([required.disabled, required.getAttribute("aria-checked")]).toEqual([true, "true"]);
		expect(screen.getByRole("checkbox", { description: "Counts visits.", name: "Analytics" }).getAttribute("aria-checked")).toBe(
			"false"
		);

		fireEvent.click(screen.getByRole("checkbox", { name: "Analytics" }));
		fireEvent.click(screen.getByRole("checkbox", { name: "Videos" }));
		fireEvent.click(screen.getByRole("checkbox", { name: "Analytics" }));
		click("Save selection");

		expect(onChange).toHaveBeenLastCalledWith(["session", "video"]);
		expect(stored()).toEqual({ accepted: ["video"], asked: ["analytics", "video"] });
	});

	it("opens again for its own key, takes the focus, gives it back and withdraws", () => {
		window.localStorage.setItem(KEY, JSON.stringify({ accepted: ["analytics"], asked: ["analytics"] }));
		render(
			<>
				<button type="button">Cookie settings</button>
				{banner([ANALYTICS])}
			</>
		);
		const opener = screen.getByRole("button", { name: "Cookie settings" });
		opener.focus();

		act(() => openConsentSettings("another-key"));
		expect(shown()).toBe(false);

		act(() => openConsentSettings(KEY));
		expect(document.activeElement).toBe(screen.getByRole("region", { name: "Cookies" }));

		click("Reject all");
		expect(shown()).toBe(false);
		expect(document.activeElement).toBe(opener);
		expect(onChange).toHaveBeenLastCalledWith([]);
	});

	it("takes the focus when the settings are asked for while it is already on screen", () => {
		render(banner([ANALYTICS]));
		act(() => openConsentSettings(KEY));

		expect(document.activeElement).toBe(screen.getByRole("region", { name: "Cookies" }));
	});

	it("asks again when an optional item was added, and runs nothing until then", () => {
		window.localStorage.setItem(KEY, JSON.stringify({ accepted: ["analytics"], asked: ["analytics"] }));
		render(banner([ANALYTICS, VIDEO]));

		expect(shown()).toBe(true);
		expect(onChange.mock.calls).toEqual([[[]]]);
	});

	it("never asks when everything is required", () => {
		render(banner([SESSION]));

		expect(shown()).toBe(false);
		expect(onChange.mock.calls).toEqual([[["session"]]]);
	});

	it.each([
		"not json",
		"null",
		"1",
		"{}",
		'{"accepted":["analytics"]}',
		'{"accepted":"analytics","asked":["analytics"]}',
		'{"accepted":[1],"asked":["analytics"]}',
	])("asks when the stored value is %s", (value) => {
		window.localStorage.setItem(KEY, value);
		render(banner([ANALYTICS]));

		expect(shown()).toBe(true);
		expect(onChange.mock.calls).toEqual([[[]]]);
	});

	it("still works for the visit when the browser blocks storage", () => {
		const blocked = () => {
			throw new DOMException("blocked", "SecurityError");
		};
		vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
		render(banner([ANALYTICS]));
		click("Accept all");

		expect(shown()).toBe(false);
		expect(onChange).toHaveBeenLastCalledWith(["analytics"]);
	});
});
