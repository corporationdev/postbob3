import { RegistryContext } from "@effect/atom-react";
import { AtomRegistry } from "effect/unstable/reactivity";
import type { PropsWithChildren } from "react";

export const appAtomRegistry = AtomRegistry.make();

export function AtomRegistryProvider({ children }: PropsWithChildren) {
  return (
    <RegistryContext.Provider value={appAtomRegistry}>
      {children}
    </RegistryContext.Provider>
  );
}
