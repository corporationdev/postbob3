import { defineConfig } from "tsup";

export default defineConfig({
  clean: true,
  entry: ["src/main.ts", "src/preload.ts"],
  external: ["electron"],
  format: ["cjs"],
  outDir: "dist",
  outExtension: () => ({ js: ".cjs" }),
  platform: "node",
  splitting: false,
  target: "node24",
});
