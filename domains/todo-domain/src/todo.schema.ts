import mongoose, { type Document, type Model } from "mongoose";

const { Schema } = mongoose;

export type TodoDocument = Document & {
	createdAt: Date;
	done: boolean;
	title: string;
};
export type TodoMongooseModel = Model<TodoDocument>;

const todoSchema = new Schema<TodoDocument>(
	{
		done: { default: false, type: Boolean },
		title: { required: true, type: String },
	},
	{ autoCreate: true, autoIndex: true, collection: "todos", timestamps: true }
);

export const getTodoModel = (mongooseConnection: mongoose.Connection): TodoMongooseModel =>
	(mongooseConnection.models.Todo as TodoMongooseModel) ||
	mongooseConnection.model<TodoDocument, TodoMongooseModel>("Todo", todoSchema);
