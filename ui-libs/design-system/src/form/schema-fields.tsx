import { useStore } from "@tanstack/react-form";
import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import type { z } from "zod";
import { FieldLegend, FieldSet } from "../components/ui/field";
import { cn } from "../lib/utils";
import { BoundArrayField, BoundSelectField } from "./bound-fields";
import { fieldContext, useFormContext } from "./contexts";
import type { AnyLayout } from "./define-layout";
import { leafPaths } from "./define-layout";
import type { SchemaInfo } from "./describe-schema";
import { describeSchema } from "./describe-schema";
import { FormWizard } from "./form-wizard";
import { LEAF_CONTROLS } from "./schema-controls";
import { defaultValueOf } from "./schema-defaults";
import type { SchemaFieldsLabels } from "./schema-fields-labels";
import { schemaOfForm } from "./use-app-form";

type Env = { labels: SchemaFieldsLabels; layout: AnyLayout; schema: z.ZodObject };

const SchemaEnv = createContext<Env | null>(null);

const useEnv = (): Env => {
	const env = useContext(SchemaEnv);
	if (!env) {
		throw new Error("SchemaFields: a field was rendered outside <SchemaFields>.");
	}
	return env;
};

/** Binds `path` of the surrounding form to the bound field inside, as `form.AppField` does. */
const FieldBinding = ({ children, mode, path }: { children: ReactNode; mode?: "array"; path: string }) => {
	const form = useFormContext();

	return (
		<form.Field mode={mode} name={path as never}>
			{(api) => <fieldContext.Provider value={api as never}>{children}</fieldContext.Provider>}
		</form.Field>
	);
};

const GRID_COLUMNS: Record<number, string> = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };

/** A child of the container at `prefix` is listed in `only` (or holds, or sits under, a listed path). */
const included = (path: string, only: readonly string[] | undefined) =>
	only === undefined || only.some((entry) => entry === path || entry.startsWith(`${path}.`) || path.startsWith(`${entry}.`));

const childKey = (prefix: string, path: string) => {
	const rest = path.slice(prefix.length);
	return path.startsWith(prefix) && rest !== "" && !rest.includes(".") ? rest : undefined;
};

/** The rows the layout names first (when all their fields sit at this level), then every other field on its own. */
const orderItems = (prefix: string, keys: string[], rows: AnyLayout["rows"], only: readonly string[] | undefined) => {
	const present = new Set(keys.filter((key) => included(`${prefix}${key}`, only)));
	const used = new Set<string>();
	const items: string[][] = [];
	for (const row of rows ?? []) {
		const rowKeys = [row].flat().map((path) => childKey(prefix, path));
		const known = rowKeys.filter((key): key is string => key !== undefined && present.has(key) && !used.has(key));
		if (known.length === rowKeys.length) {
			items.push(known);
			for (const key of known) {
				used.add(key);
			}
		}
	}
	for (const key of present) {
		if (!used.has(key)) {
			items.push([key]);
		}
	}
	return items;
};

type NodeProps = { name: string; only?: readonly string[]; path: string; schema: z.ZodType };

/** Hides its children while `visibleWhen` is false and resets the field to its default when it becomes hidden. */
const Conditional = ({
	children,
	path,
	schema,
	visibleWhen,
}: {
	children: ReactNode;
	path: string;
	schema: z.ZodType;
	visibleWhen: (values: never) => boolean;
}) => {
	const form = useFormContext();
	const values = useStore(form.store, (state) => state.values);
	const visible = visibleWhen(values as never);
	const wasVisible = useRef(visible);

	useEffect(() => {
		if (wasVisible.current && !visible) {
			form.setFieldValue(path as never, defaultValueOf(schema) as never);
		}
		wasVisible.current = visible;
	}, [form, path, schema, visible]);

	return visible ? children : null;
};

const GroupNode = ({ info, name, only, path, schema }: NodeProps & { info: SchemaInfo }) => (
	<FieldSet>
		<FieldLegend>{info.meta.label?.() ?? name}</FieldLegend>
		<Level only={only} prefix={`${path}.`} schema={schema} />
	</FieldSet>
);

type Union = NonNullable<SchemaInfo["union"]>;

const valueAt = (values: unknown, path: string) =>
	path
		.split(".")
		.reduce<unknown>((value, key) => (typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined), values);

/** A `z.discriminatedUnion`: a select for the discriminator, then only the active branch's other fields. */
const UnionNode = ({ info, name, path, union }: Omit<NodeProps, "only" | "schema"> & { info: SchemaInfo; union: Union }) => {
	const form = useFormContext();
	const { discriminator, options } = union;
	const discriminatorPath = `${path}.${discriminator}`;
	const current = useStore(form.store, (state) => valueAt(state.values, discriminatorPath));
	const branch = options.find((option) => defaultValueOf(option.shape[discriminator] as z.ZodType) === current) ?? options[0];
	const previous = useRef(current);

	useEffect(() => {
		if (previous.current !== current && branch) {
			form.setFieldValue(path as never, defaultValueOf(branch) as never);
		}
		previous.current = current;
	}, [branch, current, form, path]);

	const first = options[0]?.shape[discriminator] as z.ZodType | undefined;
	const meta = first ? describeSchema(first).meta : {};
	const choices =
		meta.options?.map((option) => ({ label: option.label(), value: option.value })) ??
		options.map((option) => {
			const value = String(defaultValueOf(option.shape[discriminator] as z.ZodType));
			return { label: value, value };
		});
	const others = Object.keys(branch?.shape ?? {})
		.filter((key) => key !== discriminator)
		.map((key) => `${path}.${key}`);

	return (
		<FieldSet>
			<FieldLegend>{info.meta.label?.() ?? name}</FieldLegend>
			<FieldBinding path={discriminatorPath}>
				<BoundSelectField
					description={meta.hint?.()}
					label={meta.label?.() ?? discriminator}
					options={choices}
					showErrors={meta.showErrors}
				/>
			</FieldBinding>
			{branch ? <Level only={others} prefix={`${path}.`} schema={branch} /> : null}
		</FieldSet>
	);
};

const ArrayNode = ({ info, name, path }: Omit<NodeProps, "only" | "schema"> & { info: SchemaInfo }) => {
	const { labels } = useEnv();
	const { element } = info;
	const rows = element && describeSchema(element).base === "object" ? element : undefined;
	const renderRow = useCallback(
		(index: number) => (rows ? <Level prefix={`${path}[${index}].`} schema={rows} /> : null),
		[path, rows]
	);
	const newItem = useMemo(() => (rows ? defaultValueOf(rows) : undefined), [rows]);

	if (!rows) {
		throw new Error(`SchemaFields: "${path}" is an array of something other than objects; use ui.tags or ui.multiSelect.`);
	}

	return (
		<FieldBinding mode="array" path={path}>
			<BoundArrayField
				addLabel={info.meta.addLabel?.() ?? labels.array.add}
				description={info.meta.hint?.()}
				dragLabel={labels.array.drag}
				emptyLabel={labels.array.empty}
				label={info.meta.label?.() ?? name}
				max={info.checks.max}
				min={info.checks.min}
				moveDownLabel={labels.array.moveDown}
				moveUpLabel={labels.array.moveUp}
				newItem={newItem}
				removeLabel={labels.array.remove}
				reorderable
				showErrors={info.meta.showErrors}
			>
				{renderRow}
			</BoundArrayField>
		</FieldBinding>
	);
};

const Node = ({ name, only, path, schema }: NodeProps) => {
	const { labels } = useEnv();
	const info = describeSchema(schema);
	if (info.widget === "group" && info.union) {
		return <UnionNode info={info} name={name} path={path} union={info.union} />;
	}
	if (info.widget === "group" && info.shape) {
		return <GroupNode info={info} name={name} only={only} path={path} schema={schema} />;
	}
	if (info.widget === "array") {
		return <ArrayNode info={info} name={name} path={path} />;
	}
	const Control = info.widget ? LEAF_CONTROLS[info.widget] : undefined;
	if (!Control) {
		throw new Error(`SchemaFields: "${path}" (${info.base}) has no widget; wrap it with a ui.* helper.`);
	}

	return (
		<FieldBinding path={path}>
			<Control fallbackLabel={name} info={info} labels={labels} />
		</FieldBinding>
	);
};

const Item = (props: NodeProps) => {
	const { layout } = useEnv();
	const visibleWhen = layout.fields?.[props.path]?.visibleWhen;
	const node = <Node {...props} />;

	return visibleWhen ? (
		<Conditional path={props.path} schema={props.schema} visibleWhen={visibleWhen}>
			{node}
		</Conditional>
	) : (
		node
	);
};

/** The fields of one object schema (the form, a group or an array row), `only` limiting them to some paths. */
const Level = ({ only, prefix, schema }: { only?: readonly string[]; prefix: string; schema: z.ZodType }) => {
	const { layout } = useEnv();
	const shape = describeSchema(schema).shape ?? {};

	return (
		<div className="flex flex-col gap-4">
			{orderItems(prefix, Object.keys(shape), layout.rows, only).map((row) => (
				<div className={cn(row.length > 1 && "grid gap-4", row.length > 1 && GRID_COLUMNS[row.length])} key={row.join("|")}>
					{row.map((key) => {
						const field = shape[key];
						return field ? <Item key={key} name={key} only={only} path={`${prefix}${key}`} schema={field} /> : null;
					})}
				</div>
			))}
		</div>
	);
};

const Steps = ({ steps }: { steps: NonNullable<AnyLayout["steps"]> }) => {
	const { labels, schema } = useEnv();
	if (!labels.wizard) {
		throw new Error("SchemaFields: the layout has steps, so `labels.wizard` is required.");
	}
	const wizardSteps = steps.map((step) => ({
		content: <Level only={step.fields} prefix="" schema={schema} />,
		description: step.description?.(),
		fields: leafPaths(schema, step.fields),
		id: step.id,
		title: step.title(),
	}));

	return <FormWizard labels={labels.wizard} steps={wizardSteps} />;
};

export type SchemaFieldsProps = {
	labels: SchemaFieldsLabels;
	layout?: AnyLayout;
	/** Defaults to the schema the form was built from with `useAppForm({ schema })`. */
	schema?: z.ZodObject;
};

/**
 * Renders every field of a form schema: each entry's widget comes from its `ui.*` meta (or its Zod type), its label from the
 * meta, and its limits (`maxLength`, `min`, `type="email"`, ...) from the schema. Use it inside `<form.AppForm>`, within a
 * `<form.Form>` or `<form.Dialog>`; with `steps` in the layout it renders the whole wizard, `<form>` included.
 */
export const SchemaFields = ({ labels, layout, schema: schemaProp }: SchemaFieldsProps) => {
	const form = useFormContext();
	const schema = schemaProp ?? schemaOfForm(form);
	if (!schema) {
		throw new Error("SchemaFields: pass a `schema`, or build the form with useAppForm({ schema }).");
	}
	const env = useMemo(() => ({ labels, layout: layout ?? {}, schema }), [labels, layout, schema]);

	return (
		<SchemaEnv.Provider value={env}>
			{env.layout.steps ? <Steps steps={env.layout.steps} /> : <Level prefix="" schema={schema} />}
		</SchemaEnv.Provider>
	);
};
