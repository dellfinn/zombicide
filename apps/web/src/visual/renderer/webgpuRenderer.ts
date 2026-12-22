import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";

export type RendererPreference = "auto" | "webgpu" | "webgl";
export type ActiveRendererBackend = "webgpu" | "webgl2" | "unknown";

export interface VigiliaWebGpuRendererOptions {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly antialias: boolean;
  readonly alpha?: boolean;
  readonly shadows?: boolean;
  readonly toneMapping?: THREE.ToneMapping;
  readonly toneMappingExposure?: number;
  readonly preference?: RendererPreference;
}

interface RendererBackendCandidate {
  readonly isWebGPUBackend?: boolean;
  readonly isWebGLBackend?: boolean;
}

interface RendererCandidate {
  readonly backend?: RendererBackendCandidate | null;
  readonly isWebGLRenderer?: boolean;
}

export function resolveRendererPreference(search?: string): RendererPreference {
  const rawSearch = search ?? (typeof window !== "undefined" ? window.location.search : "");
  if (rawSearch === "") return "auto";
  const params = new URLSearchParams(rawSearch);
  const value = params.get("renderer")?.trim().toLowerCase();
  if (value === "webgpu") return "webgpu";
  if (value === "webgl") return "webgl";
  return "auto";
}

export function isWebGpuAvailable(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { readonly gpu?: unknown };
  return "gpu" in nav && Boolean(nav.gpu);
}

export function resolveR3fCanvas(
  canvas: HTMLCanvasElement | EventTarget,
): HTMLCanvasElement | OffscreenCanvas {
  if (typeof HTMLCanvasElement !== "undefined" && canvas instanceof HTMLCanvasElement) {
    return canvas;
  }
  if (typeof OffscreenCanvas !== "undefined" && canvas instanceof OffscreenCanvas) {
    return canvas;
  }
  throw new TypeError("Expected HTMLCanvasElement or OffscreenCanvas for WebGPURenderer");
}

export function detectRendererBackend(renderer: unknown): ActiveRendererBackend {
  if (typeof renderer !== "object" || renderer === null) return "unknown";
  const candidate = renderer as RendererCandidate;
  if (candidate.backend?.isWebGPUBackend === true) return "webgpu";
  if (candidate.backend?.isWebGLBackend === true || candidate.isWebGLRenderer === true) {
    return "webgl2";
  }
  return "unknown";
}

function createConfiguredRenderer(
  options: VigiliaWebGpuRendererOptions,
  forceWebGL: boolean,
): WebGPURenderer {
  const renderer = new WebGPURenderer({
    canvas: options.canvas,
    antialias: options.antialias,
    ...(options.alpha !== undefined ? { alpha: options.alpha } : {}),
    powerPreference: "high-performance",
    forceWebGL,
  });
  renderer.toneMapping = options.toneMapping ?? THREE.AgXToneMapping;
  renderer.toneMappingExposure = options.toneMappingExposure ?? 1.02;
  renderer.shadowMap.enabled = options.shadows ?? true;
  return renderer;
}

export async function createVigiliaWebGpuRenderer(
  options: VigiliaWebGpuRendererOptions,
): Promise<WebGPURenderer> {
  const preference = options.preference ?? resolveRendererPreference();
  const forceWebGL = preference === "webgl" || !isWebGpuAvailable();
  const renderer = createConfiguredRenderer(options, forceWebGL);

  try {
    await renderer.init();
    return renderer;
  } catch (error) {
    if (forceWebGL) {
      throw error;
    }
    try {
      renderer.dispose();
    } catch {
      // Ignore cleanup errors on a partially initialized WebGPU renderer.
    }
    console.warn("[WebGPU] Initialization failed; falling back to WebGL2 backend:", error);
    const fallbackRenderer = createConfiguredRenderer(options, true);
    await fallbackRenderer.init();
    return fallbackRenderer;
  }
}
