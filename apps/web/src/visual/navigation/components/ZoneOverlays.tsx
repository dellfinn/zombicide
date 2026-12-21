import { Html } from "../../HtmlOverlay";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { isPointerDrag } from "../coordinates";
import type { NavigationResourcePool } from "../resources";
import {
  DEFAULT_DRAG_THRESHOLD_PX,
  NAVIGATION_LAYER_Y,
  type NavigationTheme,
  type ScreenPoint,
  type ZoneId,
  type ZoneVisualState,
} from "../types";

export interface ZoneOverlaysProps {
  readonly zones: readonly ZoneVisualState[];
  readonly pool: NavigationResourcePool;
  readonly theme: NavigationTheme;
  readonly dragThresholdPx?: number;
  readonly showInlineBadges?: boolean;
  readonly pathDestinationZoneId?: ZoneId | null;
  readonly allowMoveOnClick?: boolean;
  readonly onHoverZone?: (zoneId: ZoneId | null) => void;
  readonly onSelectZone?: (zoneId: ZoneId) => void;
  readonly onRequestMove?: (targetZoneId: ZoneId) => void;
}

function ZoneInlineBadge({
  zone,
  theme,
}: {
  readonly zone: ZoneVisualState;
  readonly theme: NavigationTheme;
}) {
  return (
    <Html
      position={[0, NAVIGATION_LAYER_Y.MARKER_AND_DOOR, 0]}
      center
      style={{ pointerEvents: "none", userSelect: "none" }}
    >
      <div
        aria-label={`${zone.zoneId}: ${zone.cue.ariaLabel}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "2px 6px",
          borderRadius: "4px",
          background: theme.colors.panelBg,
          border: `1px solid ${zone.color}`,
          color: theme.colors.textPrimary,
          fontSize: "11px",
          fontWeight: 700,
          letterSpacing: "0.02em",
          whiteSpace: "nowrap",
        }}
      >
        {theme.showAccessibilitySymbols && zone.cue.glyph.length > 0 && (
          <span style={{ color: zone.color }}>{zone.cue.glyph}</span>
        )}
        {zone.movementCost !== null && zone.isAccessibleDestination && (
          <span>{zone.movementCost} PA</span>
        )}
        {zone.crowdBadge !== null && zone.crowdBadge.length > 0 && <span>{zone.crowdBadge}</span>}
      </div>
    </Html>
  );
}

interface ZoneOverlayItemProps {
  readonly zone: ZoneVisualState;
  readonly pool: NavigationResourcePool;
  readonly theme: NavigationTheme;
  readonly rangeRingGeom: ReturnType<NavigationResourcePool["getUnitRingGeometry"]>;
  readonly showInlineBadges: boolean;
  readonly pathDestinationZoneId: ZoneId | null;
  readonly onHoverZone?: (zoneId: ZoneId | null) => void;
  readonly onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  readonly onClick: (zone: ZoneVisualState, event: ThreeEvent<MouseEvent>) => void;
  readonly invalidate: () => void;
}

function resolveZoneFrameGeometry(zone: ZoneVisualState, pool: NavigationResourcePool) {
  if (!zone.selected && !zone.hovered && zone.role === "neutral") return null;
  const wallInset = Math.min(0.24, Math.min(zone.bounds.width, zone.bounds.depth) * 0.14);
  return pool.getZoneFrameGeometry(
    Math.max(0.24, zone.bounds.width - wallInset),
    Math.max(0.24, zone.bounds.depth - wallInset),
    zone.selected || zone.hovered ? 0.068 : 0.048,
  );
}

interface ZoneDecorationsProps {
  readonly zone: ZoneVisualState;
  readonly pool: NavigationResourcePool;
  readonly theme: NavigationTheme;
  readonly fillGeom: ReturnType<NavigationResourcePool["getZonePolygonGeometry"]>;
  readonly rangeRingGeom: ReturnType<NavigationResourcePool["getUnitRingGeometry"]>;
  readonly hasCustomPolygon: boolean;
}

function ZoneOverlayDecorations({
  zone,
  pool,
  theme,
  fillGeom,
  rangeRingGeom,
  hasCustomPolygon,
}: ZoneDecorationsProps) {
  const patternMat =
    theme.showAccessibilityPatterns && zone.role !== "neutral"
      ? pool.getPatternMaterial(zone.cue.pattern, zone.color, theme.opacity.pattern)
      : null;
  const frameGeom = resolveZoneFrameGeometry(zone, pool);
  const patternScale: [number, number, number] = hasCustomPolygon
    ? [1, 1, 1]
    : [zone.bounds.width * 0.96, 1, zone.bounds.depth * 0.96];
  return (
    <>
      {patternMat && (
        <mesh
          position={[0, NAVIGATION_LAYER_Y.ZONE_PATTERN, 0]}
          scale={patternScale}
          geometry={fillGeom}
          material={patternMat}
          raycast={() => {}}
        />
      )}
      {frameGeom && (
        <mesh
          position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER, 0]}
          geometry={frameGeom}
          material={pool.getFillMaterial(zone.color, theme.opacity.border)}
          raycast={() => {}}
        />
      )}
      {zone.isInRange && (
        <mesh
          position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER + 0.002, 0]}
          scale={[zone.bounds.width, 1, zone.bounds.depth]}
          geometry={rangeRingGeom}
          material={pool.getFillMaterial(theme.colors.range, 0.42)}
          raycast={() => {}}
        />
      )}
    </>
  );
}

function ZoneOverlayItem(props: ZoneOverlayItemProps) {
  const { zone, pool, theme, rangeRingGeom, showInlineBadges, pathDestinationZoneId } = props;
  const hasCustomPolygon = Boolean(zone.bounds.polygon && zone.bounds.polygon.length >= 3);
  const fillGeom = pool.getZonePolygonGeometry(zone.bounds);
  const isPathDestination = pathDestinationZoneId === zone.zoneId;
  const showZoneBadge =
    showInlineBadges &&
    !isPathDestination &&
    zone.hovered &&
    ((zone.movementCost !== null && zone.isAccessibleDestination) || zone.crowdBadge !== null);

  return (
    <group position={[zone.bounds.center[0], 0, zone.bounds.center[2]]}>
      <mesh
        position={[0, NAVIGATION_LAYER_Y.ZONE_FILL, 0]}
        scale={hasCustomPolygon ? [1, 1, 1] : [zone.bounds.width, 1, zone.bounds.depth]}
        geometry={fillGeom}
        material={pool.getFillMaterial(zone.color, zone.fillOpacity)}
        onPointerOver={(event) => {
          event.stopPropagation();
          props.onHoverZone?.(zone.zoneId);
          props.invalidate();
        }}
        onPointerOut={(event) => {
          event.stopPropagation();
          props.onHoverZone?.(null);
          props.invalidate();
        }}
        onPointerDown={props.onPointerDown}
        onClick={(event) => {
          props.onClick(zone, event);
        }}
      />
      <ZoneOverlayDecorations
        zone={zone}
        pool={pool}
        theme={theme}
        fillGeom={fillGeom}
        rangeRingGeom={rangeRingGeom}
        hasCustomPolygon={hasCustomPolygon}
      />
      {showZoneBadge && <ZoneInlineBadge zone={zone} theme={theme} />}
    </group>
  );
}

function useZonePointerHandlers(
  dragThresholdPx: number,
  allowMoveOnClick: boolean,
  invalidate: () => void,
  onSelectZone?: (zoneId: ZoneId) => void,
  onRequestMove?: (targetZoneId: ZoneId) => void,
) {
  const pointerDownRef = useRef<ScreenPoint | null>(null);
  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
  };
  const handleZoneClick = (zone: ZoneVisualState, event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (event.delta >= dragThresholdPx) return;
    if (down && isPointerDrag(down, { x: event.clientX, y: event.clientY }, dragThresholdPx))
      return;
    onSelectZone?.(zone.zoneId);
    if (allowMoveOnClick && zone.isAccessibleDestination && !zone.isBlocked) {
      onRequestMove?.(zone.zoneId);
    }
    invalidate();
  };
  return { handlePointerDown, handleZoneClick };
}

/**
 * Renderiza polígonos de zonas, padrões de acessibilidade, bordas de seleção/hover/alcance
 * e trata raycasting respeitando o filtro de arraste da câmera (C02).
 */
export function ZoneOverlays({
  zones,
  pool,
  theme,
  dragThresholdPx = DEFAULT_DRAG_THRESHOLD_PX,
  showInlineBadges = true,
  pathDestinationZoneId = null,
  allowMoveOnClick = true,
  onHoverZone,
  onSelectZone,
  onRequestMove,
}: ZoneOverlaysProps) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  });

  const rangeRingGeom = pool.getUnitRingGeometry(0.4, 0.48);
  const { handlePointerDown, handleZoneClick } = useZonePointerHandlers(
    dragThresholdPx,
    allowMoveOnClick,
    invalidate,
    onSelectZone,
    onRequestMove,
  );

  return (
    <group name="navigation-zone-overlays">
      {zones.map((zone) => (
        <ZoneOverlayItem
          key={zone.zoneId}
          zone={zone}
          pool={pool}
          theme={theme}
          rangeRingGeom={rangeRingGeom}
          showInlineBadges={showInlineBadges}
          pathDestinationZoneId={pathDestinationZoneId}
          onHoverZone={onHoverZone}
          onPointerDown={handlePointerDown}
          onClick={handleZoneClick}
          invalidate={invalidate}
        />
      ))}
    </group>
  );
}
