const TOKEN_STORAGE_KEY = "postbob.authToken";

export interface DesktopConnection {
  readonly authToken: string;
  readonly httpBaseUrl: string;
  readonly wsBaseUrl: string;
}

export interface DesktopBridge {
  readonly getConnection: () => Promise<DesktopConnection>;
  readonly openExternal: (url: string) => Promise<void>;
}

let connectionPromise: Promise<DesktopConnection> | undefined;

const browserConnection = (): DesktopConnection => {
  const current = new URL(window.location.href);
  const suppliedToken = current.searchParams.get("_token");
  if (suppliedToken) {
    localStorage.setItem(TOKEN_STORAGE_KEY, suppliedToken);
    current.searchParams.delete("_token");
    window.history.replaceState(
      null,
      "",
      current.pathname + current.search + current.hash
    );
  }
  const authToken =
    suppliedToken ??
    localStorage.getItem(TOKEN_STORAGE_KEY) ??
    (import.meta.env.DEV ? "postbob-development-token" : "");
  const configured = import.meta.env.VITE_POSTBOB_SERVER_URL?.trim();
  const base = new URL(configured || window.location.origin);
  const ws = new URL(base);
  ws.protocol = ws.protocol === "https:" ? "wss:" : "ws:";
  return { authToken, httpBaseUrl: base.toString(), wsBaseUrl: ws.toString() };
};

export const getConnection = (): Promise<DesktopConnection> => {
  connectionPromise ??=
    window.postbobDesktop?.getConnection() ??
    Promise.resolve(browserConnection());
  return connectionPromise;
};
