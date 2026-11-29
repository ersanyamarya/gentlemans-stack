import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { useAppForm } from "./use-app-form";

afterEach(cleanup);

const schema = z.object({ email: z.email("Enter a valid email"), name: z.string().min(1, "Name is required") });
const labels = {
	back: "Back",
	next: "Next",
	step: (current: number, total: number) => `Step ${current} of ${total}`,
	submit: "Finish",
};

const Wizard = ({
	onStepChange,
	onSubmit,
}: {
	onStepChange?: (index: number) => void;
	onSubmit: (v: z.infer<typeof schema>) => void;
}) => {
	const form = useAppForm({
		defaultValues: { email: "", name: "" },
		onSubmit: ({ value }) => onSubmit(value),
		validators: { onChange: schema },
	});

	return (
		<form.AppForm>
			<form.Wizard
				labels={labels}
				onStepChange={onStepChange}
				steps={[
					{
						content: <form.AppField name="name">{(field) => <field.Text label="Name" />}</form.AppField>,
						fields: ["name"],
						id: "one",
						title: "Who are you",
					},
					{
						content: <form.AppField name="email">{(field) => <field.Text label="Email" type="email" />}</form.AppField>,
						fields: ["email"],
						id: "two",
						title: "How to reach you",
					},
				]}
			/>
		</form.AppForm>
	);
};

describe("form.Wizard", () => {
	it("blocks Next while the step's fields are invalid and shows their errors", async () => {
		render(<Wizard onSubmit={vi.fn()} />);
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		expect(await screen.findByText("Name is required")).toBeTruthy();
		expect(screen.queryByLabelText("Email")).toBeNull();
		expect(screen.getByText("Step 1 of 2")).toBeTruthy();
	});

	it("does not show the next step's errors before the user gets there", async () => {
		render(<Wizard onSubmit={vi.fn()} />);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		await screen.findByLabelText("Email");
		expect(screen.queryByText("Enter a valid email")).toBeNull();
		expect(screen.getByText("Step 2 of 2")).toBeTruthy();
	});

	it("keeps the values when going back, and the last step submits the whole form once", async () => {
		const onSubmit = vi.fn();
		const onStepChange = vi.fn();
		render(<Wizard onStepChange={onStepChange} onSubmit={onSubmit} />);
		fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		fireEvent.click(await screen.findByRole("button", { name: "Back" }));
		expect((await screen.findByLabelText<HTMLInputElement>("Name")).value).toBe("Ada");
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "ada@example.com" } });
		fireEvent.click(screen.getByRole("button", { name: "Finish" }));
		await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
		expect(onSubmit).toHaveBeenCalledWith({ email: "ada@example.com", name: "Ada" });
		expect(onStepChange).toHaveBeenCalledWith(1);
	});

	it("marks the current step", () => {
		render(<Wizard onSubmit={vi.fn()} />);
		expect(document.querySelectorAll("[aria-current=step]")).toHaveLength(1);
	});
});
