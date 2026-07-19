import { PostbobRpc } from "@postbob/contracts";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Schedule from "effect/Schedule";
import * as RpcClient from "effect/unstable/rpc/RpcClient";
import * as RpcSerialization from "effect/unstable/rpc/RpcSerialization";
import * as Socket from "effect/unstable/socket/Socket";
import { getConnection } from "./connection";

const makeRuntime = async () => {
  const connection = await getConnection();
  const rpcUrl = new URL("/rpc", connection.wsBaseUrl);
  rpcUrl.searchParams.set("token", connection.authToken);
  const socketLayer = Socket.layerWebSocket(rpcUrl.toString()).pipe(
    Layer.provide(Socket.layerWebSocketConstructorGlobal)
  );
  const protocolLayer = Layer.effect(
    RpcClient.Protocol,
    RpcClient.makeProtocolSocket({
      retryPolicy: Schedule.exponential("100 millis"),
      retryTransientErrors: true,
    })
  ).pipe(
    Layer.provide(Layer.mergeAll(socketLayer, RpcSerialization.layerJson))
  );
  const makeClient = RpcClient.make(PostbobRpc);
  type Client = Effect.Success<typeof makeClient>;
  class PostbobRpcClient extends Context.Service<PostbobRpcClient, Client>()(
    "@postbob/web/PostbobRpcClient"
  ) {}
  const clientLayer = Layer.effect(PostbobRpcClient, makeClient).pipe(
    Layer.provide(protocolLayer)
  );
  const runtime = ManagedRuntime.make(clientLayer);
  const client = await runtime.runPromise(PostbobRpcClient);
  return { client, runtime };
};

export const rpc = makeRuntime();
