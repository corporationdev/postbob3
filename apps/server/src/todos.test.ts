import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "vitest";
import { makeTodoRepositoryLayer, TodoRepository } from "./todos.ts";

describe("TodoRepository", () => {
  it("persists, toggles, and deletes todos", async () => {
    const directory = mkdtempSync(join(tmpdir(), "postbob-todos-"));
    const program = Effect.gen(function* () {
      const todos = yield* TodoRepository;
      const created = yield* todos.create("Verify the architecture");
      expect(created.completed).toBe(false);
      const toggled = yield* todos.toggle(created.id);
      expect(toggled.completed).toBe(true);
      expect((yield* todos.list).map((todo) => todo.title)).toEqual([
        "Verify the architecture",
      ]);
      yield* todos.remove(created.id);
      expect(yield* todos.list).toEqual([]);
    });
    await Effect.runPromise(
      program.pipe(
        Effect.provide(makeTodoRepositoryLayer(join(directory, "test.db"))),
        Effect.scoped
      )
    );
  });
});
