import * as Schema from "effect/Schema";
import * as Rpc from "effect/unstable/rpc/Rpc";
import * as RpcGroup from "effect/unstable/rpc/RpcGroup";

export const Todo = Schema.Struct({
  completed: Schema.Boolean,
  createdAt: Schema.String,
  id: Schema.String,
  title: Schema.String,
  updatedAt: Schema.String,
});
export type Todo = typeof Todo.Type;

export class TodoNotFound extends Schema.TaggedErrorClass<TodoNotFound>()(
  "TodoNotFound",
  {
    id: Schema.String,
    message: Schema.String,
  }
) {}

export class InvalidTodoTitle extends Schema.TaggedErrorClass<InvalidTodoTitle>()(
  "InvalidTodoTitle",
  {
    message: Schema.String,
  }
) {}

export const TodoChanged = Schema.Struct({
  kind: Schema.Literals(["snapshot", "created", "updated", "deleted"]),
  revision: Schema.Number,
  todos: Schema.Array(Todo),
});
export type TodoChanged = typeof TodoChanged.Type;

export const TodoListRpc = Rpc.make("todo.list", {
  payload: Schema.Struct({}),
  success: Schema.Array(Todo),
});

export const TodoCreateRpc = Rpc.make("todo.create", {
  error: InvalidTodoTitle,
  payload: Schema.Struct({ title: Schema.String }),
  success: Todo,
});

export const TodoToggleRpc = Rpc.make("todo.toggle", {
  error: TodoNotFound,
  payload: Schema.Struct({ id: Schema.String }),
  success: Todo,
});

export const TodoDeleteRpc = Rpc.make("todo.delete", {
  error: TodoNotFound,
  payload: Schema.Struct({ id: Schema.String }),
  success: Schema.Void,
});

export const TodoSubscribeRpc = Rpc.make("todo.subscribe", {
  payload: Schema.Struct({}),
  stream: true,
  success: TodoChanged,
});

export const PostbobRpc = RpcGroup.make(
  TodoListRpc,
  TodoCreateRpc,
  TodoToggleRpc,
  TodoDeleteRpc,
  TodoSubscribeRpc
);
