import type { Todo } from "@postbob/contracts";
import { Atom } from "effect/unstable/reactivity";

export const todosAtom = Atom.make<readonly Todo[]>([]).pipe(
  Atom.withLabel("todos")
);
export const connectionStateAtom = Atom.make<"connecting" | "live" | "offline">(
  "connecting"
).pipe(Atom.withLabel("connection-state"));
export const todoErrorAtom = Atom.make<string | null>(null).pipe(
  Atom.withLabel("todo-error")
);
