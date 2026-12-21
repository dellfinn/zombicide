export type AssetCategory =
  | "hero"
  | "enemy"
  | "enemy_variant"
  | "animation"
  | "piece"
  | "equipment"
  | "environment";

export interface AssetManifestEntry {
  readonly id: string;
  /** Caminho relativo à pasta previews/ (ex: "herois/silas.glb") */
  readonly path: string;
  readonly category: AssetCategory;
  readonly scale: number;
  readonly rotationY: number;
  readonly yOffset: number;
  readonly animationPath?: string;
  /** Nomes dos objetos de apresentação soltos no GLB que devem ser ocultados ao carregar */
  readonly presentationNodes?: readonly string[];
  /** Nome do nó da base embutida no GLB (ex: "Base") */
  readonly baseNodeName?: string;
  readonly equipmentNodes?: readonly string[];
  readonly variants?: readonly string[];
  readonly fallbackId?: string;
  readonly heightMeters?: number;
}
