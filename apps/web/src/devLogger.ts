export type DevLogLevel = "info" | "warn" | "error" | "crash" | "nav";

export interface DevLogPayload {
  readonly level: DevLogLevel;
  readonly message: string;
  readonly stack?: string;
  readonly componentStack?: string;
  readonly url?: string;
  readonly timestamp?: string;
}

const DEV_LOG_ENDPOINT = "/__dev_log";
let installed = false;

function formatArg(arg: unknown): string {
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === "string") return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

export function sendDevLog(payload: DevLogPayload): void {
  if (!import.meta.env.DEV || typeof window === "undefined") return;
  const body = JSON.stringify({
    ...payload,
    url: payload.url ?? window.location.href,
    timestamp: payload.timestamp ?? new Date().toLocaleTimeString("pt-BR"),
  });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(DEV_LOG_ENDPOINT, blob)) return;
    }
    void fetch(DEV_LOG_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // Silencia falha de transporte de log em dev
    });
  } catch {
    // Nunca lança exceção a partir do logger
  }
}

export function installDevBrowserLogging(): void {
  if (!import.meta.env.DEV || installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (event) => {
    const err = event.error instanceof Error ? event.error : null;
    sendDevLog({
      level: "error",
      message: err ? `${err.name}: ${err.message}` : event.message || "Uncaught window error",
      stack:
        err?.stack ??
        (event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : undefined),
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    const err = reason instanceof Error ? reason : null;
    sendDevLog({
      level: "error",
      message: err
        ? `UnhandledRejection: ${err.name}: ${err.message}`
        : `UnhandledRejection: ${formatArg(reason)}`,
      stack: err?.stack,
    });
  });

  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    origError(...args);
    const errArg = args.find((a): a is Error => a instanceof Error);
    sendDevLog({
      level: "error",
      message: args.map((arg) => formatArg(arg)).join(" "),
      stack: errArg?.stack,
    });
  };

  const origWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    origWarn(...args);
    sendDevLog({
      level: "warn",
      message: args.map((arg) => formatArg(arg)).join(" "),
    });
  };

  sendDevLog({ level: "info", message: "Browser dev logger conectado ao terminal do Vite." });
}
