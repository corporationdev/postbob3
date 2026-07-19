import Mime from "@effect/platform-node/Mime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/unstable/http";
import { PostbobConfig } from "./config.ts";

export const healthRouteLayer = HttpRouter.add(
  "GET",
  "/health",
  HttpServerResponse.jsonUnsafe({ service: "postbob", status: "ok" })
);

export const staticRouteLayer = HttpRouter.add(
  "GET",
  "*",
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const config = yield* PostbobConfig;
    const requestUrl = HttpServerRequest.toURL(request);
    if (Option.isNone(requestUrl)) {
      return HttpServerResponse.text("Bad Request", { status: 400 });
    }

    if (config.devUrl) {
      const redirect = new URL(
        requestUrl.value.pathname + requestUrl.value.search,
        config.devUrl
      );
      return HttpServerResponse.redirect(redirect.toString(), { status: 302 });
    }

    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = path.resolve(config.staticDir);
    const relative =
      requestUrl.value.pathname === "/"
        ? "index.html"
        : requestUrl.value.pathname.slice(1);
    const candidate = path.resolve(root, relative);
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      return HttpServerResponse.text("Invalid path", { status: 400 });
    }

    const read = (file: string) => fs.readFile(file).pipe(Effect.option);
    const requested = yield* read(candidate);
    const filePath = Option.isSome(requested)
      ? candidate
      : path.join(root, "index.html");
    const data = Option.isSome(requested) ? requested : yield* read(filePath);
    if (Option.isNone(data)) {
      return HttpServerResponse.text(
        "Postbob web assets are missing. Run `bun run build`.",
        { status: 503 }
      );
    }
    return HttpServerResponse.uint8Array(data.value, {
      contentType: Mime.getType(filePath) ?? "application/octet-stream",
      headers: {
        "Cache-Control": filePath.endsWith("index.html")
          ? "no-cache"
          : "public, max-age=31536000, immutable",
      },
    });
  })
);
