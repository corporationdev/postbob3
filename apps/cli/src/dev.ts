import { resolve } from "node:path";

process.env.POSTBOB_AUTH_TOKEN = "postbob-development-token";
process.env.POSTBOB_DATA_DIR = resolve(
  import.meta.dirname,
  "../../../.postbob"
);
process.env.POSTBOB_DEV_URL = "http://127.0.0.1:5173";
process.env.POSTBOB_NO_OPEN = "1";
process.argv.push("web");

await import("./main.ts");
