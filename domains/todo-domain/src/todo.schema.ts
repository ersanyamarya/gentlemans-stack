import type { Todo } from "@gentlemans-stack/todo-model";
import mongoose, { type HydratedDocument, type Model, type SchemaDefinitionProperty } from "mongoose";

const { Schema } = mongoose;

type TodoStoredField = Exclude<keyof Todo, "createdAt" | "id">;
export type TodoPersistence = Omit<Todo, "createdAt" | "id"> & {
	createdAt: Date;
	updatedAt: Date;
};
type TodoSchemaDefinition = {
	[Field in TodoStoredField]-?: SchemaDefinitionProperty<Todo[Field], TodoPersistence>;
};

export type TodoDocument = HydratedDocument<TodoPersistence>;
export type TodoMongooseModel = Model<TodoPersistence>;

const todoSchemaDefinition = {
	done: { default: false, type: Boolean },
	ownerId: { required: true, type: String },
	title: { required: true, type: String },
	workspaceId: { required: true, type: String },
} satisfies TodoSchemaDefinition;

const todoSchema = new Schema<TodoPersistence, TodoMongooseModel>(todoSchemaDefinition, {
	autoCreate: true,
	autoIndex: true,
	collection: "todos",
	timestamps: true,
});

// Every query is scoped to one workspace and listed oldest first. Key order is the index order, so it is not sorted alphabetically.
// biome-ignore assist/source/useSortedKeys: workspaceId must lead the compound index
todoSchema.index({ workspaceId: 1, createdAt: 1 });

export const getTodoModel = (mongooseConnection: mongoose.Connection): TodoMongooseModel =>
	(mongooseConnection.models.Todo as TodoMongooseModel) ||
	mongooseConnection.model<TodoPersistence, TodoMongooseModel>("Todo", todoSchema);
