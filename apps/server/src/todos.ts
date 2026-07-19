import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type * as NodeSqlite from "node:sqlite";
import {
  InvalidTodoTitle,
  type Todo,
  type TodoChanged,
  TodoNotFound,
} from "@postbob/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Stream from "effect/Stream";

// Keep this specifier dynamic so bundlers do not incorrectly normalize the
// Node-only `node:sqlite` module to an unsupported bare `sqlite` import.
const { DatabaseSync } = (await import(
  `node:${"sqlite"}`
)) as typeof NodeSqlite;

export interface TodoRepositoryService {
  readonly changes: Stream.Stream<TodoChanged>;
  readonly close: Effect.Effect<void>;
  readonly create: (title: string) => Effect.Effect<Todo, InvalidTodoTitle>;
  readonly list: Effect.Effect<readonly Todo[]>;
  readonly remove: (id: string) => Effect.Effect<void, TodoNotFound>;
  readonly toggle: (id: string) => Effect.Effect<Todo, TodoNotFound>;
}

export class TodoRepository extends Context.Service<
  TodoRepository,
  TodoRepositoryService
>()("@postbob/server/TodoRepository") {}

const rowToTodo = (row: Record<string, unknown>): Todo => ({
  completed: Number(row.completed) === 1,
  createdAt: String(row.created_at),
  id: String(row.id),
  title: String(row.title),
  updatedAt: String(row.updated_at),
});

export const makeTodoRepositoryLayer = (databasePath: string) =>
  Layer.effect(
    TodoRepository,
    Effect.acquireRelease(
      Effect.gen(function* () {
        if (databasePath !== ":memory:") {
          mkdirSync(dirname(databasePath), { recursive: true });
        }
        const database = new DatabaseSync(databasePath);
        database.exec("PRAGMA journal_mode = WAL");
        database.exec("PRAGMA foreign_keys = ON");
        database.exec(`
          CREATE TABLE IF NOT EXISTS migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS todos (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            completed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          );
          INSERT OR IGNORE INTO migrations(version, applied_at)
          VALUES (1, datetime('now'));
        `);

        const pubsub = yield* PubSub.unbounded<TodoChanged>();
        let revision = 0;
        const listNow = (): readonly Todo[] =>
          database
            .prepare(
              "SELECT id, title, completed, created_at, updated_at FROM todos ORDER BY created_at DESC"
            )
            .all()
            .map((row) => rowToTodo(row as Record<string, unknown>));
        const publish = (kind: TodoChanged["kind"]) => {
          revision += 1;
          return PubSub.publish(pubsub, {
            kind,
            revision,
            todos: listNow(),
          }).pipe(Effect.asVoid);
        };

        const service: TodoRepositoryService = {
          changes: Stream.unwrap(
            Effect.gen(function* () {
              // Subscribe before reading the snapshot so a write cannot land
              // in the gap between initial state and the live stream.
              const subscription = yield* PubSub.subscribe(pubsub);
              const snapshot: TodoChanged = {
                kind: "snapshot" as const,
                revision,
                todos: listNow(),
              };
              return Stream.concat(
                Stream.make(snapshot),
                Stream.fromSubscription(subscription)
              );
            })
          ),
          close: PubSub.shutdown(pubsub).pipe(
            Effect.andThen(Effect.sync(() => database.close()))
          ),
          create: (input) =>
            Effect.gen(function* () {
              const title = input.trim();
              if (title.length === 0) {
                return yield* new InvalidTodoTitle({
                  message: "A todo needs a title.",
                });
              }
              if (title.length > 160) {
                return yield* new InvalidTodoTitle({
                  message: "Todo titles must be 160 characters or fewer.",
                });
              }
              const todo: Todo = {
                completed: false,
                createdAt: new Date().toISOString(),
                id: randomUUID(),
                title,
                updatedAt: new Date().toISOString(),
              };
              database
                .prepare(
                  "INSERT INTO todos(id, title, completed, created_at, updated_at) VALUES (?, ?, 0, ?, ?)"
                )
                .run(todo.id, todo.title, todo.createdAt, todo.updatedAt);
              yield* publish("created");
              return todo;
            }),
          list: Effect.sync(listNow),
          remove: (id) =>
            Effect.gen(function* () {
              const result = database
                .prepare("DELETE FROM todos WHERE id = ?")
                .run(id);
              if (result.changes === 0) {
                return yield* new TodoNotFound({
                  id,
                  message: "Todo not found.",
                });
              }
              yield* publish("deleted");
            }),
          toggle: (id) =>
            Effect.gen(function* () {
              const row = database
                .prepare(
                  "SELECT id, title, completed, created_at, updated_at FROM todos WHERE id = ?"
                )
                .get(id) as Record<string, unknown> | undefined;
              if (!row) {
                return yield* new TodoNotFound({
                  id,
                  message: "Todo not found.",
                });
              }
              const updatedAt = new Date().toISOString();
              database
                .prepare(
                  "UPDATE todos SET completed = ?, updated_at = ? WHERE id = ?"
                )
                .run(Number(row.completed) === 1 ? 0 : 1, updatedAt, id);
              const updated = database
                .prepare(
                  "SELECT id, title, completed, created_at, updated_at FROM todos WHERE id = ?"
                )
                .get(id) as Record<string, unknown>;
              yield* publish("updated");
              return rowToTodo(updated);
            }),
        };
        return service;
      }),
      (service) => service.close
    )
  );
