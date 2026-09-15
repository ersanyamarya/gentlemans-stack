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
	title: { required: true, type: String },
} satisfies TodoSchemaDefinition;

const todoSchema = new Schema<TodoPersistence, TodoMongooseModel>(todoSchemaDefinition, {
	autoCreate: true,
	autoIndex: true,
	collection: "todos",
	timestamps: true,
});

export const getTodoModel = (mongooseConnection: mongoose.Connection): TodoMongooseModel =>
	(mongooseConnection.models.Todo as TodoMongooseModel) ||
	mongooseConnection.model<TodoPersistence, TodoMongooseModel>("Todo", todoSchema);
