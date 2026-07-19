import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { app, BrowserWindow, ipcMain, net, protocol, shell } from "electron";

protocol.registerSchemesAsPrivileged([
  {
    privileges: {
      corsEnabled: true,
      secure: true,
      standard: true,
      supportFetchAPI: true,
    },
    scheme: "postbob",
  },
]);

interface BackendConnection {
  readonly authToken: string;
  readonly httpBaseUrl: string;
  readonly wsBaseUrl: string;
}

let backend: ChildProcess | undefined;
let connection: BackendConnection | undefined;

const openExternal = (url: string) => {
  shell.openExternal(url).catch(console.error);
};

const reservePort = (): Promise<number> =>
  new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      if (!address || typeof address === "string") {
        probe.close();
        reject(new Error("Could not reserve a backend port."));
        return;
      }
      const { port } = address;
      probe.close(() => resolvePort(port));
    });
  });

const startBackend = async (): Promise<BackendConnection> => {
  const port = await reservePort();
  const authToken = randomBytes(32).toString("base64url");
  const backendEntry = resolve(__dirname, "../../cli/dist/postbob.js");
  const dataDir = join(app.getPath("userData"), "backend");
  const child = spawn(
    process.execPath,
    [
      backendEntry,
      "web",
      "--port",
      String(port),
      "--host",
      "127.0.0.1",
      "--data-dir",
      dataDir,
      "--no-open",
    ],
    {
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        POSTBOB_AUTH_TOKEN: authToken,
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  backend = child;
  child.stderr?.on("data", (chunk) =>
    process.stderr.write(`[postbob:backend] ${String(chunk)}`)
  );

  await new Promise<void>((resolveReady, reject) => {
    let output = "";
    const timeout = setTimeout(
      () => reject(new Error("Postbob backend did not become ready.")),
      15_000
    );
    child.once("exit", (code) => {
      clearTimeout(timeout);
      reject(
        new Error(
          `Postbob backend exited during startup (${code ?? "unknown"}).`
        )
      );
    });
    child.stdout?.on("data", (chunk) => {
      const text = String(chunk);
      process.stdout.write(`[postbob:backend] ${text}`);
      output += text;
      if (output.includes("POSTBOB_READY:")) {
        clearTimeout(timeout);
        resolveReady();
      }
    });
  });

  const httpBaseUrl = `http://127.0.0.1:${port}`;
  return { authToken, httpBaseUrl, wsBaseUrl: `ws://127.0.0.1:${port}` };
};

const installProtocol = (targetOrigin: string) => {
  protocol.handle("postbob", async (request) => {
    const incoming = new URL(request.url);
    const target = new URL(incoming.pathname + incoming.search, targetOrigin);
    const response = await net.fetch(target.toString());
    const headers = new Headers(response.headers);
    headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: http: https:; connect-src http: https: ws: wss:;"
    );
    return new Response(response.body, {
      headers,
      status: response.status,
      statusText: response.statusText,
    });
  });
};

const runSmokeTest = async (window: BrowserWindow) => {
  const title = `Electron live task ${Date.now()}`;
  await window.webContents.executeJavaScript(`
    (async () => {
      const waitFor = async (predicate, timeout = 12000) => {
        const started = Date.now();
        while (!predicate()) {
          if (Date.now() - started > timeout) throw new Error('Timed out waiting for renderer state');
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      };
      await waitFor(() => document.body.innerText.includes('Live'));
      const input = document.querySelector('[data-testid="todo-input"]');
      const submit = document.querySelector('[data-testid="todo-submit"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(title)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 50));
      submit.click();
      await waitFor(() => document.querySelector('[data-testid="todo-list"]').innerText.includes(${JSON.stringify(title)}));
      return document.title;
    })()
  `);
  console.log("POSTBOB_ELECTRON_SMOKE_OK");
  app.quit();
};

app.whenReady().then(async () => {
  connection = await startBackend();
  installProtocol(connection.httpBaseUrl);

  ipcMain.handle("postbob:connection", () => connection);
  ipcMain.handle("postbob:open-external", async (_event, rawUrl: string) => {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Unsupported URL protocol.");
    }
    await shell.openExternal(url.toString());
  });

  const window = new BrowserWindow({
    backgroundColor: "#ffffff",
    height: 860,
    minHeight: 600,
    minWidth: 760,
    show: process.env.POSTBOB_SMOKE_TEST !== "1",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(__dirname, "preload.cjs"),
      sandbox: true,
    },
    width: 1360,
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      openExternal(url);
    }
    return { action: "deny" };
  });
  await window.loadURL("postbob://app/");
  if (process.env.POSTBOB_SMOKE_TEST === "1") {
    await runSmokeTest(window);
  }
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (backend && !backend.killed) {
    backend.kill("SIGTERM");
  }
});
