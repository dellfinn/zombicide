export type PwaCacheStrategy = "bypass" | "cache-first" | "network-first";

export interface ServiceWorkerSupportInput {
  readonly hasServiceWorker: boolean;
  readonly isSecureContext: boolean;
  readonly hostname: string;
}

export interface ServiceWorkerSupportResult {
  readonly ok: boolean;
  readonly reason?: string;
}

const BYPASS_PREFIXES: readonly string[] = [
  "/socket.io",
  "/audio/",
  "/health",
  "/__dev_log",
  "/__debug",
  "/__vite_ping",
  "/@vite",
  "/@fs",
  "/@id",
  "/node_modules",
  "/src/",
];

const CACHE_FIRST_PREFIXES: readonly string[] = ["/assets/", "/draco/", "/icons/"];

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function shouldBypassPwaCache(pathname: string): boolean {
  return BYPASS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function resolvePwaCacheStrategy(pathname: string, isNavigate: boolean): PwaCacheStrategy {
  if (shouldBypassPwaCache(pathname)) {
    return "bypass";
  }
  if (isNavigate) {
    return "network-first";
  }
  if (
    pathname === "/manifest.webmanifest" ||
    CACHE_FIRST_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return "cache-first";
  }
  return "network-first";
}

export function canRegisterServiceWorker(
  input: ServiceWorkerSupportInput,
): ServiceWorkerSupportResult {
  if (!input.hasServiceWorker) {
    return { ok: false, reason: "Navegador sem suporte a Service Worker." };
  }
  if (input.isSecureContext || LOCAL_HOSTNAMES.has(input.hostname)) {
    return { ok: true };
  }
  return {
    ok: false,
    reason:
      "Service Worker requer HTTPS ou localhost. No Chrome do Android pela rede local, ative chrome://flags/#unsafely-treat-insecure-origin-as-secure com esta origem HTTP ou use HTTPS.",
  };
}

async function doRegisterServiceWorker(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    console.info(`[PWA] Service Worker registrado (${registration.scope}).`);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[PWA] Falha ao registrar Service Worker: ${message}`);
  }
}

export function registerPwa(): void {
  if (typeof window === "undefined") return;

  const support = canRegisterServiceWorker({
    hasServiceWorker: "serviceWorker" in navigator,
    isSecureContext: window.isSecureContext,
    hostname: window.location.hostname,
  });

  if (!support.ok) {
    if (support.reason !== undefined) {
      console.info(`[PWA] ${support.reason}`);
    }
    return;
  }

  window.addEventListener("load", () => {
    void doRegisterServiceWorker();
  });
}
