import * as THREE from "three";
import type { AccessibilityPattern, WorldVec3, ZoneWorldBounds } from "./types";

function drawAccessibilityPattern(
  ctx: CanvasRenderingContext2D,
  pattern: AccessibilityPattern,
  color: string,
  size: number,
): void {
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 6;

  if (pattern === "diagonal-stripes") {
    for (let offset = -size; offset < size * 2; offset += 24) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + size, size);
      ctx.stroke();
    }
  } else if (pattern === "crosshatch") {
    for (let offset = -size; offset < size * 2; offset += 28) {
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(offset + size, size);
      ctx.moveTo(offset + size, 0);
      ctx.lineTo(offset, size);
      ctx.stroke();
    }
  } else if (pattern === "dashed-border") {
    ctx.setLineDash([16, 12]);
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, size - 16, size - 16);
  } else if (pattern === "double-border") {
    ctx.strokeRect(6, 6, size - 12, size - 12);
    ctx.strokeRect(18, 18, size - 36, size - 36);
  } else if (pattern === "dotted-border") {
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, size - 16, size - 16);
  } else if (pattern === "radial-ring") {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Pool de recursos WebGL (geometrias, materiais e texturas de padrão acessível)
 * com ciclo de vida encapsulado por instância e `dispose()` explícito ao desmontar.
 * Não mantém estado global mutável.
 */
export class NavigationResourcePool {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();
  private readonly textures = new Map<string, THREE.Texture>();
  private disposed = false;

  getUnitPlaneGeometry(): THREE.PlaneGeometry {
    const key = "unit-plane";
    const cached = this.geometries.get(key);
    if (cached instanceof THREE.PlaneGeometry) return cached;
    const geom = new THREE.PlaneGeometry(1, 1);
    geom.rotateX(-Math.PI / 2);
    this.geometries.set(key, geom);
    return geom;
  }

  getUnitRingGeometry(inner = 0.36, outer = 0.46): THREE.RingGeometry {
    const key = `ring-${inner}-${outer}`;
    const cached = this.geometries.get(key);
    if (cached instanceof THREE.RingGeometry) return cached;
    const geom = new THREE.RingGeometry(inner, outer, 28);
    geom.rotateX(-Math.PI / 2);
    this.geometries.set(key, geom);
    return geom;
  }

  getUnitCircleGeometry(radius = 0.22): THREE.CircleGeometry {
    const key = `circle-${radius}`;
    const cached = this.geometries.get(key);
    if (cached instanceof THREE.CircleGeometry) return cached;
    const geom = new THREE.CircleGeometry(radius, 20);
    geom.rotateX(-Math.PI / 2);
    this.geometries.set(key, geom);
    return geom;
  }

  getUnitBorderBarGeometry(): THREE.BoxGeometry {
    const key = "border-bar";
    const cached = this.geometries.get(key);
    if (cached instanceof THREE.BoxGeometry) return cached;
    const geom = new THREE.BoxGeometry(1, 0.008, 0.08);
    this.geometries.set(key, geom);
    return geom;
  }

  /**
   * Cria ou reutiliza uma moldura retangular plana vazada (ShapeGeometry com furo),
   * eliminando sobreposição/z-fighting nos cantos e dropouts sub-pixel.
   */
  getZoneFrameGeometry(width: number, depth: number, thickness: number): THREE.ShapeGeometry {
    const w = Math.max(0.2, width);
    const d = Math.max(0.2, depth);
    const t = Math.min(thickness, Math.min(w, d) * 0.25);
    const key = `frame-${w.toFixed(3)}-${d.toFixed(3)}-${t.toFixed(3)}`;
    const cached = this.geometries.get(key);
    if (cached instanceof THREE.ShapeGeometry) return cached;

    const hw = w / 2;
    const hd = d / 2;
    const ihw = Math.max(0.02, hw - t);
    const ihd = Math.max(0.02, hd - t);

    const outer = new THREE.Shape();
    outer.moveTo(-hw, -hd);
    outer.lineTo(hw, -hd);
    outer.lineTo(hw, hd);
    outer.lineTo(-hw, hd);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-ihw, -ihd);
    hole.lineTo(-ihw, ihd);
    hole.lineTo(ihw, ihd);
    hole.lineTo(ihw, -ihd);
    hole.closePath();
    outer.holes.push(hole);

    const geom = new THREE.ShapeGeometry(outer);
    geom.rotateX(-Math.PI / 2);
    this.geometries.set(key, geom);
    return geom;
  }

  /**
   * Cria ou reutiliza uma geometria poligonal plana em XZ centrada na origem local da zona.
   */
  getZonePolygonGeometry(bounds: ZoneWorldBounds): THREE.BufferGeometry {
    if (!bounds.polygon || bounds.polygon.length < 3) {
      return this.getUnitPlaneGeometry();
    }
    const signature = bounds.polygon
      .map((p) => `${(p[0] - bounds.center[0]).toFixed(3)},${(p[2] - bounds.center[2]).toFixed(3)}`)
      .join("|");
    const key = `poly-${signature}`;
    const cached = this.geometries.get(key);
    if (cached) return cached;

    const shape = new THREE.Shape();
    bounds.polygon.forEach((pt, index) => {
      const lx = pt[0] - bounds.center[0];
      const lz = pt[2] - bounds.center[2];
      if (index === 0) shape.moveTo(lx, -lz);
      else shape.lineTo(lx, -lz);
    });
    shape.closePath();

    const geom = new THREE.ShapeGeometry(shape);
    geom.rotateX(-Math.PI / 2);
    this.geometries.set(key, geom);
    return geom;
  }

  /**
   * Cria ou reutiliza geometria de polilinha para caminhos e linhas de visão.
   */
  getPolylineGeometry(key: string, points: readonly WorldVec3[]): THREE.BufferGeometry {
    const signature = `${key}:${points.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(3)},${p[2].toFixed(2)}`).join("|")}`;
    const cached = this.geometries.get(signature);
    if (cached) return cached;

    const flat = new Float32Array(points.length * 3);
    for (let i = 0; i < points.length; i += 1) {
      flat[i * 3] = points[i][0];
      flat[i * 3 + 1] = points[i][1];
      flat[i * 3 + 2] = points[i][2];
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(flat, 3));
    this.geometries.set(signature, geom);
    return geom;
  }

  getFillMaterial(color: string, opacity: number): THREE.MeshBasicMaterial {
    const key = `fill-${color}-${opacity.toFixed(2)}`;
    const cached = this.materials.get(key);
    if (cached instanceof THREE.MeshBasicMaterial) return cached;

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      visible: opacity > 0.001,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getLineMaterial(color: string, opacity: number): THREE.LineBasicMaterial {
    const key = `line-${color}-${opacity.toFixed(2)}`;
    const cached = this.materials.get(key);
    if (cached instanceof THREE.LineBasicMaterial) return cached;

    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: false,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getPatternTexture(pattern: AccessibilityPattern, color: string): THREE.Texture | null {
    if (typeof document === "undefined" || pattern === "solid") return null;
    const key = `tex-${pattern}-${color}`;
    const cached = this.textures.get(key);
    if (cached) return cached;

    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    drawAccessibilityPattern(ctx, pattern, color, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
    this.textures.set(key, texture);
    return texture;
  }

  getPatternMaterial(
    pattern: AccessibilityPattern,
    color: string,
    opacity: number,
  ): THREE.MeshBasicMaterial | null {
    const tex = this.getPatternTexture(pattern, color);
    if (!tex) return null;
    const key = `patmat-${pattern}-${color}-${opacity.toFixed(2)}`;
    const cached = this.materials.get(key);
    if (cached instanceof THREE.MeshBasicMaterial) return cached;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.set(key, mat);
    return mat;
  }

  getStats(): {
    readonly geometries: number;
    readonly materials: number;
    readonly textures: number;
    readonly disposed: boolean;
  } {
    return {
      geometries: this.geometries.size,
      materials: this.materials.size,
      textures: this.textures.size,
      disposed: this.disposed,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const geom of this.geometries.values()) geom.dispose();
    this.geometries.clear();
    for (const mat of this.materials.values()) mat.dispose();
    this.materials.clear();
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
  }
}
