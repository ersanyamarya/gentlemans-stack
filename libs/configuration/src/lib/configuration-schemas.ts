import { z } from "zod";

export const numberTransformSchema = z.coerce.number({
	error: "Invalid number",
});
