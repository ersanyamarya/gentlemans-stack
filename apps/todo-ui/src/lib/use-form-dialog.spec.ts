import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFormDialog } from "./use-form-dialog";

afterEach(cleanup);

const setup = (options: { reset?: boolean; submit: (value: { name: string }) => Promise<unknown> }) => {
	const formApi = { reset: vi.fn() };
	const onDone = vi.fn();
	const { result } = renderHook(() => useFormDialog({ onDone, ...options }));
	return { formApi, onDone, run: () => result.current({ formApi, value: { name: "x" } }) };
};

describe("useFormDialog", () => {
	it("submits the value, then resets and calls onDone", async () => {
		const submit = vi.fn(() => Promise.resolve());
		const { formApi, onDone, run } = setup({ submit });
		await run();
		expect(submit).toHaveBeenCalledWith({ name: "x" });
		expect(formApi.reset).toHaveBeenCalledOnce();
		expect(onDone).toHaveBeenCalledOnce();
	});

	it("keeps the values and does not call onDone when the submit fails", async () => {
		const { formApi, onDone, run } = setup({ submit: () => Promise.reject(new Error("nope")) });
		await run();
		expect(formApi.reset).not.toHaveBeenCalled();
		expect(onDone).not.toHaveBeenCalled();
	});

	it("skips the reset with reset: false", async () => {
		const { formApi, onDone, run } = setup({ reset: false, submit: () => Promise.resolve() });
		await run();
		expect(formApi.reset).not.toHaveBeenCalled();
		expect(onDone).toHaveBeenCalledOnce();
	});

	it("does not rethrow the failure", async () => {
		const { run } = setup({ submit: () => Promise.reject(new Error("nope")) });
		await expect(run()).resolves.toBeUndefined();
	});
});
