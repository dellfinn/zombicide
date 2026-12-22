import { Html } from "../HtmlOverlay";
import { memo, useMemo } from "react";
import { getPieceAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import { computeMarkerOffset } from "./positioning";
import { getOrCreateStandardMaterial, useEffectsResourcePool } from "./resources";
import { FLAT_TOKEN_BASE_Y, type MarkerSlot, type ZoneWorldBounds } from "./types";

export type BoardTokenKind =
  | "primeiro-jogador"
  | "acao-gratis"
  | "apodrecido"
  | "bilis-derramada"
  | "barulho"
  | "cripta-amarela-fechada"
  | "cripta-amarela-aberta"
  | "cripta-violeta-fechada"
  | "cripta-violeta-aberta";

const TOKEN_LABELS: Readonly<Record<BoardTokenKind, string>> = {
  "primeiro-jogador": "Primeiro Jogador",
  "acao-gratis": "Ação Grátis",
  apodrecido: "Apodrecido",
  "bilis-derramada": "Bílis Derramada",
  barulho: "Barulho",
  "cripta-amarela-fechada": "Cripta Amarela (Fechada)",
  "cripta-amarela-aberta": "Cripta Amarela (Aberta)",
  "cripta-violeta-fechada": "Cripta Violeta (Fechada)",
  "cripta-violeta-aberta": "Cripta Violeta (Aberta)",
};

const TOKEN_COLORS: Readonly<Record<BoardTokenKind, string>> = {
  "primeiro-jogador": "#e0b341",
  "acao-gratis": "#4cc990",
  apodrecido: "#7a8a3e",
  "bilis-derramada": "#4fa832",
  barulho: "#e87a38",
  "cripta-amarela-fechada": "#e5b93b",
  "cripta-amarela-aberta": "#f7d66b",
  "cripta-violeta-fechada": "#9b59d0",
  "cripta-violeta-aberta": "#c285f2",
};

export interface BoardToken3DProps {
  readonly id: string;
  readonly kind: BoardTokenKind;
  readonly zone: ZoneWorldBounds;
  readonly slot?: MarkerSlot;
  readonly showLabel?: boolean;
  readonly labelOverride?: string;
  readonly active?: boolean;
  readonly onSelect?: () => void;
}

function BoardTokenLabel({
  text,
  borderColor,
}: {
  readonly text: string;
  readonly borderColor: string;
}) {
  return (
    <Html position={[0, 0.36, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
      <div
        style={{
          padding: "2px 6px",
          borderRadius: "4px",
          background: "rgba(18, 15, 12, 0.9)",
          border: `1px solid ${borderColor}`,
          color: "#f8edd8",
          fontSize: "10px",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {text}
      </div>
    </Html>
  );
}

export const BoardToken3D = memo(function BoardToken3D(props: BoardToken3DProps) {
  const { id, kind, zone, labelOverride, onSelect } = props;
  const slot = props.slot ?? "east";
  const showLabel = props.showLabel ?? false;
  const active = props.active ?? true;
  const pool = useEffectsResourcePool();
  const asset = useMemo(() => (kind === "barulho" ? null : getPieceAsset(kind)), [kind]);
  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        elevationY: FLAT_TOKEN_BASE_Y,
        marginRatio: kind === "barulho" ? 0.42 : undefined,
      }),
    [zone, slot, kind],
  );
  const fallbackMat = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: TOKEN_COLORS[kind],
        roughness: 0.6,
        metalness: 0.35,
      }),
    [pool, kind],
  );
  if (!active || (kind !== "barulho" && !asset)) return null;

  const fallbackMesh = (
    <mesh
      geometry={pool.geometries.noiseDisc}
      material={fallbackMat}
      position={[0, 0.035, 0]}
      castShadow={false}
      receiveShadow
    />
  );

  return (
    <group
      name={`board-token-${kind}-${id}`}
      position={position}
      onClick={
        onSelect
          ? (e) => {
              e.stopPropagation();
              if (e.delta < 5) onSelect();
            }
          : undefined
      }
    >
      {asset ? (
        <GltfPieceModel
          previewPath={asset.path}
          scale={asset.scale}
          yOffset={asset.yOffset}
          castShadow={false}
          receiveShadow
          fallback={fallbackMesh}
        />
      ) : (
        fallbackMesh
      )}
      {showLabel && (
        <BoardTokenLabel
          text={labelOverride ?? TOKEN_LABELS[kind]}
          borderColor={TOKEN_COLORS[kind]}
        />
      )}
    </group>
  );
});
