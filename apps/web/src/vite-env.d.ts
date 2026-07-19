/// <reference types="vite/client" />

import type { DesktopBridge } from "./rpc/connection";

declare global {
  interface Window {
    readonly postbobDesktop?: DesktopBridge;
  }
}
