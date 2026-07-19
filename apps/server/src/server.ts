import { createServer } from "node:http";
import { join } from "node:path";
import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpRouter, HttpServer } from "effect/unstable/http";
import type { PostbobConfigValue } from "./config.ts";
import { PostbobConfig } from "./config.ts";
import { healthRouteLayer, staticRouteLayer } from "./http.ts";
import { rpcRouteLayer } from "./rpc.ts";
import { makeTodoRepositoryLayer } from "./todos.ts";

export const makeServerLayer = (
  config: PostbobConfigValue,
  onReady?: () => void
) => {
  const routes = Layer.mergeAll(
    healthRouteLayer,
    rpcRouteLayer,
    staticRouteLayer
  );
  const httpServer = NodeHttpServer.layer(createServer, {
    host: config.host,
    port: config.port,
  });
  const ready = Layer.effectDiscard(
    Effect.gen(function* () {
      yield* HttpServer.HttpServer;
      yield* Effect.sync(() => onReady?.());
    })
  );
  return Layer.merge(
    HttpRouter.serve(routes, { disableLogger: true }),
    ready
  ).pipe(
    Layer.provideMerge(httpServer),
    Layer.provide(makeTodoRepositoryLayer(join(config.dataDir, "postbob.db"))),
    Layer.provide(Layer.succeed(PostbobConfig, config)),
    Layer.provide(NodeServices.layer)
  );
};

export const runServer = (config: PostbobConfigValue, onReady?: () => void) =>
  Layer.launch(makeServerLayer(config, onReady));

export const serverAddress = Effect.gen(function* () {
  const server = yield* HttpServer.HttpServer;
  return server.address;
});
