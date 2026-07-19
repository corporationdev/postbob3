import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as Effect from "effect/Effect";

export interface WebOptions {
  readonly dataDir: string;
  readonly devUrl?: string;
  readonly host: string;
  readonly noOpen: boolean;
  readonly port: number;
}

const openUrl = (target: string) => {
  let command = "xdg-open";
  if (process.platform === "darwin") {
    command = "open";
  } else if (process.platform === "win32") {
    command = "cmd";
  }
  const commandArgs =
    process.platform === "win32" ? ["/c", "start", "", target] : [target];
  const child = spawn(command, commandArgs, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
};

export const runWeb = (options: WebOptions) =>
  Effect.gen(function* () {
    const { runServer } = yield* Effect.promise(
      () => import("@postbob/server")
    );
    const launch = yield* Effect.sync(() => {
      const dataDir = resolve(options.dataDir);
      const sourceDir = dirname(fileURLToPath(import.meta.url));
      const staticDir = resolve(sourceDir, "../../web/dist");
      mkdirSync(dataDir, { recursive: true });

      const authPath = join(dataDir, "auth-token");
      const authToken =
        process.env.POSTBOB_AUTH_TOKEN ??
        (existsSync(authPath)
          ? readFileSync(authPath, "utf8").trim()
          : randomBytes(32).toString("base64url"));
      if (!existsSync(authPath)) {
        writeFileSync(authPath, authToken, { mode: 0o600 });
      }

      const displayHost =
        options.host === "0.0.0.0" ? "127.0.0.1" : options.host;
      const url = new URL(`http://${displayHost}:${options.port}`);
      url.searchParams.set("_token", authToken);

      return { authToken, dataDir, staticDir, url };
    });

    return yield* runServer(
      {
        authToken: launch.authToken,
        dataDir: launch.dataDir,
        ...(options.devUrl ? { devUrl: new URL(options.devUrl) } : {}),
        host: options.host,
        openBrowser: !options.noOpen,
        port: options.port,
        staticDir: launch.staticDir,
      },
      () => {
        console.log(`POSTBOB_READY:${launch.url.toString()}`);
        console.log(`Postbob data: ${launch.dataDir}`);
        if (!options.noOpen) {
          setTimeout(() => openUrl(launch.url.toString()), 250).unref();
        }
      }
    );
  });
