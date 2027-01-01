import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountPage } from "./account/account-page";
import { ErrorScreen } from "./errors/error-screen";
import { NotFoundScreen } from "./errors/not-found-screen";
import { LandingPage } from "./landing/landing-page";
import { LegalPage } from "./legal/legal-page";
import { PRIVACY } from "./legal/privacy";
import { TERMS } from "./legal/terms";

const { invalidate } = vi.hoisted(() => ({ invalidate: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
	useLocation: () => "/",
	useRouter: () => ({ invalidate }),
}));
vi.mock("@gentlemans-stack/design-system", async (original) => ({
	...(await original<Record<string, unknown>>()),
	ThemeToggle: () => null,
}));

// Vitest resolves Firebase's Node build, which has no popups. The adapter has its own spec.
vi.mock("./account/firebase-sign-in", () => ({ createFirebaseSignIn: () => ({ hasProviders: false, prepare: vi.fn() }) }));

afterEach(cleanup);

describe("LandingPage", () => {
	it("links the stores that have an address", () => {
		render(<LandingPage config={{ playStoreUrl: "https://play.google.com/store/apps/details?id=x" }} />);

		expect(screen.getByRole("link", { name: "Google Play" }).getAttribute("href")).toContain("play.google.com");
		expect(screen.getByText("Not yet on App Store")).toBeDefined();
	});

	it("has each store picture in both themes", () => {
		const { container } = render(<LandingPage config={{}} />);

		const pictures = [...container.querySelectorAll("img")].map((image) => image.getAttribute("src"));
		expect(pictures).toHaveLength(6);
		expect(pictures).toContain("/shots/iphone-todos-dark.webp");
	});
});

describe("error screens", () => {
	it("say what happened and lead back to the start", () => {
		render(<NotFoundScreen />);

		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Page not found");
		expect(screen.getByRole("link").getAttribute("href")).toBe("/");
	});

	it("can load the page again", () => {
		const reset = vi.fn();
		render(<ErrorScreen error={new Error("x")} reset={reset} />);

		screen.getByRole("button", { name: "Try again" }).click();

		expect(reset).toHaveBeenCalled();
		expect(invalidate).toHaveBeenCalled();
	});
});

describe("LegalPage", () => {
	it("marks the gaps and says it is no legal advice", () => {
		const { container } = render(<LegalPage config={{ supportEmail: "help@example.com" }} document={PRIVACY.en} />);

		expect(screen.getByRole("note").textContent).toContain("not legal advice");
		expect(container.querySelector("mark")?.textContent).toBe("[name, postal address and email address]");
	});

	it.each([PRIVACY, TERMS])("has the same sections and list entries in both languages", (document) => {
		const shape = ({ sections }: (typeof document)["en"]) =>
			sections.map(({ items, paragraphs }) => [items?.length, paragraphs?.length]);

		expect(shape(document.de)).toEqual(shape(document.en));
	});
});

describe("AccountPage", () => {
	it("says when it is not set up", () => {
		render(<AccountPage config={{}} intent="delete" />);

		expect(screen.getByRole("status").textContent).toBe("This page is not set up yet.");
	});

	it("offers the sign-in once it is set up", () => {
		render(<AccountPage config={{ account: { apiKey: "k", iamUrl: "https://iam.example.com" } }} intent="restore" />);

		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Restore account");
		expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
	});
});
