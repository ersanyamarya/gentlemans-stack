import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { TagsFieldProps } from "./tags-field";
import { TagsField } from "./tags-field";

afterEach(cleanup);

const Controlled = ({ initial = [], ...props }: Partial<TagsFieldProps> & { initial?: string[] }) => {
	const [value, setValue] = useState(initial);
	const handleChange = useCallback((next: string[]) => setValue(next), []);

	return <TagsField label="Tags" onChange={handleChange} removeLabel="Remove" value={value} {...props} />;
};

const input = () => screen.getByLabelText("Tags") as HTMLInputElement;
const type = (text: string) => fireEvent.change(input(), { target: { value: text } });
const tags = () => screen.queryAllByRole("button").map((button) => button.getAttribute("aria-label"));

describe("TagsField", () => {
	it("adds a tag with Enter and clears the input", () => {
		render(<Controlled />);
		type("alpha");
		fireEvent.keyDown(input(), { key: "Enter" });
		expect(tags()).toEqual(["Remove alpha"]);
		expect(input().value).toBe("");
	});

	it("adds a tag with a comma", () => {
		render(<Controlled />);
		type("beta,");
		expect(tags()).toEqual(["Remove beta"]);
	});

	it("removes the last tag with Backspace on an empty input", () => {
		render(<Controlled initial={["a", "b"]} />);
		fireEvent.keyDown(input(), { key: "Backspace" });
		expect(tags()).toEqual(["Remove a"]);
	});

	it("keeps a tag's own remove button working", () => {
		render(<Controlled initial={["a", "b"]} />);
		fireEvent.click(screen.getByRole("button", { name: "Remove a" }));
		expect(tags()).toEqual(["Remove b"]);
	});

	it("ignores duplicates and blanks", () => {
		render(<Controlled initial={["a"]} />);
		type("a");
		fireEvent.keyDown(input(), { key: "Enter" });
		type("   ");
		fireEvent.keyDown(input(), { key: "Enter" });
		expect(tags()).toEqual(["Remove a"]);
	});

	it("stops adding at max and offers suggestions as a datalist", () => {
		const { container } = render(<Controlled initial={["a"]} max={1} suggestions={["x", "y"]} />);
		expect(input().disabled).toBe(true);
		expect(container.querySelectorAll("datalist option")).toHaveLength(2);
	});
});
