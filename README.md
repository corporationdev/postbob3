# Postbob

Postbob is a local-first, open-source video editor shell. This first milestone deliberately contains no video editing logic: a disposable todo workflow proves the architecture that future timeline, agent, and render services will use.

## Architecture

- React, Tailwind CSS, and shadcn/ui for the shared renderer.
- Effect RPC over one authenticated WebSocket for commands and live subscriptions.
- SQLite behind an Effect service and migration boundary.
- A dedicated Node CLI app named `postbob` launches the reusable Effect server.
- Electron starts the same CLI backend and loads the same React application.
- Electron IPC is limited to connection discovery and native shell capabilities.

## Develop

```bash
bun install
bun run dev
```

Open `http://127.0.0.1:5173`. The development runner starts the backend on port `4310` and Vite on `5173`; both share a development-only credential.

## Build and run the CLI

```bash
bun run build
bun run postbob web
```

The CLI prints an authenticated local URL and opens it unless `--no-open` is passed:

```bash
bun run postbob web --port 4400 --no-open
```

## Run Electron

```bash
bun run dev:desktop
```

## Verify

```bash
bun run typecheck
bun run test
bun run build
```

For a full local check, launch `bun run postbob web --no-open` or `bun run dev:desktop` after building.
