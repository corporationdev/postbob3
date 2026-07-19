import { PostbobRpc } from "@postbob/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/unstable/http";
import * as RpcSerialization from "effect/unstable/rpc/RpcSerialization";
import * as RpcServer from "effect/unstable/rpc/RpcServer";
import { PostbobConfig } from "./config.ts";
import { TodoRepository } from "./todos.ts";

const handlersLayer = PostbobRpc.toLayer(
  Effect.gen(function* () {
    const todos = yield* TodoRepository;
    return PostbobRpc.of({
      "todo.create": ({ title }) => todos.create(title),
      "todo.delete": ({ id }) => todos.remove(id),
      "todo.list": () => todos.list,
      "todo.subscribe": () => todos.changes,
      "todo.toggle": ({ id }) => todos.toggle(id),
    });
  })
);

export const rpcRouteLayer = HttpRouter.add(
  "GET",
  "/rpc",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const config = yield* PostbobConfig;
    const url = HttpServerRequest.toURL(request);
    if (
      url._tag === "None" ||
      url.value.searchParams.get("token") !== config.authToken
    ) {
      return HttpServerResponse.text("Unauthorized", { status: 401 });
    }
    const rpcWebSocketEffect = yield* RpcServer.toHttpEffectWebsocket(
      PostbobRpc,
      { disableTracing: true }
    ).pipe(
      Effect.provide(
        handlersLayer.pipe(Layer.provideMerge(RpcSerialization.layerJson))
      )
    );
    return yield* rpcWebSocketEffect;
  })
);
