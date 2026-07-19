import { useAtomSet, useAtomValue } from "@effect/atom-react";
import type { Todo } from "@postbob/contracts";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Stream from "effect/Stream";
import { Plus, Trash2 } from "lucide-react";
import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/ui/card";
import { Checkbox } from "./components/ui/checkbox";
import { Input } from "./components/ui/input";
import { rpc } from "./rpc/client";
import { connectionStateAtom, todoErrorAtom, todosAtom } from "./state/todos";

function readError(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "Something went wrong.";
}

type RpcSession = Awaited<typeof rpc>;
type TodoOperation = (
  client: RpcSession["client"],
  runtime: RpcSession["runtime"]
) => Promise<unknown>;

interface TodoItemProps {
  readonly divided: boolean;
  readonly onDelete: (id: string) => void;
  readonly onToggle: (id: string) => void;
  readonly todo: Todo;
}

function TodoItem({ divided, onDelete, onToggle, todo }: TodoItemProps) {
  const handleDelete = useCallback(
    () => onDelete(todo.id),
    [onDelete, todo.id]
  );
  const handleToggle = useCallback(
    () => onToggle(todo.id),
    [onToggle, todo.id]
  );

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 ${divided ? "border-t" : ""}`}
      data-testid="todo-item"
    >
      <Checkbox
        aria-label={`Mark ${todo.title} ${todo.completed ? "incomplete" : "complete"}`}
        checked={todo.completed}
        onCheckedChange={handleToggle}
      />
      <span
        className={`min-w-0 flex-1 break-words text-sm ${
          todo.completed ? "text-muted-foreground line-through" : ""
        }`}
      >
        {todo.title}
      </span>
      <Button
        aria-label={`Delete ${todo.title}`}
        className="size-8 text-muted-foreground hover:text-destructive"
        onClick={handleDelete}
        size="icon"
        variant="ghost"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

export default function App() {
  const todos = useAtomValue(todosAtom);
  const connectionState = useAtomValue(connectionStateAtom);
  const error = useAtomValue(todoErrorAtom);
  const setTodos = useAtomSet(todosAtom);
  const setConnectionState = useAtomSet(connectionStateAtom);
  const setError = useAtomSet(todoErrorAtom);
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let disposed = false;
    let streamFiber: Fiber.Fiber<void, unknown> | undefined;

    const connect = async () => {
      const { client, runtime } = await rpc;
      if (disposed) {
        return;
      }
      setTodos(await runtime.runPromise(client["todo.list"]({})));
      setConnectionState("live");
      streamFiber = runtime.runFork(
        client["todo.subscribe"]({}).pipe(
          Stream.runForEach((event) =>
            Effect.sync(() => setTodos(event.todos))
          ),
          Effect.catch((cause) =>
            Effect.sync(() => {
              console.error(cause);
              setConnectionState("offline");
            })
          )
        )
      );
    };

    connect().catch((cause) => {
      console.error(cause);
      if (!disposed) {
        setConnectionState("offline");
        setError("The local Postbob backend is unavailable.");
      }
    });

    return () => {
      disposed = true;
      if (streamFiber) {
        Effect.runPromise(Fiber.interrupt(streamFiber)).catch(console.error);
      }
    };
  }, [setConnectionState, setError, setTodos]);

  const run = useCallback(
    async (operation: TodoOperation) => {
      setError(null);
      setPending(true);
      try {
        const session = await rpc;
        await operation(session.client, session.runtime);
      } catch (cause) {
        setError(readError(cause));
      } finally {
        setPending(false);
      }
    },
    [setError]
  );

  const createTodo = (event: FormEvent) => {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) {
      return;
    }
    setTitle("");
    run((client, runtime) =>
      runtime.runPromise(client["todo.create"]({ title: nextTitle }))
    ).catch(console.error);
  };

  const handleTitleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setTitle(event.target.value);
  };

  const toggleTodo = useCallback(
    (id: string) => {
      run((client, runtime) =>
        runtime.runPromise(client["todo.toggle"]({ id }))
      ).catch(console.error);
    },
    [run]
  );

  const deleteTodo = useCallback(
    (id: string) => {
      run((client, runtime) =>
        runtime.runPromise(client["todo.delete"]({ id }))
      ).catch(console.error);
    },
    [run]
  );

  const completed = todos.filter((todo) => todo.completed).length;
  let connectionDotClass = "animate-pulse bg-muted-foreground";
  let connectionLabel = "Connecting";
  if (connectionState === "live") {
    connectionDotClass = "bg-emerald-500";
    connectionLabel = "Live";
  } else if (connectionState === "offline") {
    connectionDotClass = "bg-destructive";
    connectionLabel = "Offline";
  }

  return (
    <main className="flex min-h-screen items-start justify-center bg-muted/40 px-4 py-12 sm:py-20">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="text-2xl">Todos</CardTitle>
            <Badge className="gap-1.5 font-normal" variant="outline">
              <span className={`size-2 rounded-full ${connectionDotClass}`} />
              {connectionLabel}
            </Badge>
          </div>
          <CardDescription>
            A temporary todo list for verifying Postbob's local app
            architecture.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <form className="flex gap-2" onSubmit={createTodo}>
            <Input
              aria-label="New task"
              data-testid="todo-input"
              maxLength={160}
              onChange={handleTitleChange}
              placeholder="Add a todo"
              value={title}
            />
            <Button
              data-testid="todo-submit"
              disabled={pending || title.trim().length === 0}
              type="submit"
            >
              <Plus className="size-4" />
              Add
            </Button>
          </form>

          {error ? (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-destructive text-sm">
              {error}
            </div>
          ) : null}

          <div className="rounded-md border" data-testid="todo-list">
            {todos.length === 0 ? (
              <p className="px-4 py-10 text-center text-muted-foreground text-sm">
                No todos yet.
              </p>
            ) : (
              todos.map((todo, index) => (
                <TodoItem
                  divided={index > 0}
                  key={todo.id}
                  onDelete={deleteTodo}
                  onToggle={toggleTodo}
                  todo={todo}
                />
              ))
            )}
          </div>
        </CardContent>

        <CardFooter className="justify-between text-muted-foreground text-sm">
          <span>
            {todos.length} {todos.length === 1 ? "todo" : "todos"}
          </span>
          <span>{completed} completed</span>
        </CardFooter>
      </Card>
    </main>
  );
}
