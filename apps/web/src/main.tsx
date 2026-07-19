import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AtomRegistryProvider } from "./atom-registry";
import "./styles.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Postbob could not find its root element.");
}

createRoot(rootElement).render(
  <StrictMode>
    <AtomRegistryProvider>
      <App />
    </AtomRegistryProvider>
  </StrictMode>
);
