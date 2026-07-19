import * as Context from "effect/Context";

export interface PostbobConfigValue {
  readonly authToken: string;
  readonly dataDir: string;
  readonly devUrl?: URL;
  readonly host: string;
  readonly openBrowser: boolean;
  readonly port: number;
  readonly staticDir: string;
}

export class PostbobConfig extends Context.Service<
  PostbobConfig,
  PostbobConfigValue
>()("@postbob/server/PostbobConfig") {}
