import { homedir } from "node:os";
import { join } from "node:path";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Command, Flag } from "effect/unstable/cli";
import { runWeb } from "./web.ts";

const VERSION = "0.1.0";

const webCommand = Command.make(
  "web",
  {
    dataDir: Flag.string("data-dir").pipe(
      Flag.withDefault(
        process.env.POSTBOB_DATA_DIR ?? join(homedir(), ".postbob")
      ),
      Flag.withDescription("SQLite state directory")
    ),
    devUrl: Flag.string("dev-url").pipe(
      Flag.optional,
      Flag.withDescription("Redirect UI requests to a Vite development server")
    ),
    host: Flag.string("host").pipe(
      Flag.withDefault(process.env.POSTBOB_HOST ?? "127.0.0.1"),
      Flag.withDescription("Address to bind")
    ),
    noOpen: Flag.boolean("no-open").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Do not open the browser")
    ),
    port: Flag.integer("port").pipe(
      Flag.withDefault(Number.parseInt(process.env.POSTBOB_PORT ?? "4310", 10)),
      Flag.withDescription("Port to bind")
    ),
  },
  ({ dataDir, devUrl, host, noOpen, port }) => {
    const configuredDevUrl =
      Option.getOrUndefined(devUrl) ?? process.env.POSTBOB_DEV_URL;
    return runWeb({
      dataDir,
      ...(configuredDevUrl ? { devUrl: configuredDevUrl } : {}),
      host,
      noOpen: noOpen || process.env.POSTBOB_NO_OPEN === "1",
      port,
    });
  }
).pipe(Command.withDescription("Start the local Postbob web application"));

const root = Command.make("postbob").pipe(
  Command.withSubcommands([webCommand]),
  Command.withDescription("Postbob local CLI")
);

Command.run(root, { version: VERSION }).pipe(
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain
);
