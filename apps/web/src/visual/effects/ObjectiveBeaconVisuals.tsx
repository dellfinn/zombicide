import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type * as THREE from "three";
import { getEnvironmentAsset, getPieceAsset } from "../assets";
import { GltfPieceModel } from "./GltfPieceModel";
import {
  ProceduralBeaconFallback,
  ProceduralBlackBookFallback,
  type useBeaconMaterials,
} from "./ObjectiveBeaconParts";
import { ObjectiveSealAura } from "./ObjectiveSealAura";
import type { BeaconVisualState } from "./stateMapping";
import type { ObjectiveBeacon3DProps } from "./types";

export type ObjectiveSealKind = Parameters<typeof ObjectiveSealAura>[0]["kind"];
export type ObjectiveKind = "token" | "black_book" | "beacon";

const OBJECTIVE_RING_COLOR: Readonly<Record<"red" | "blue" | "green", string>> = {
  red: "#f06256",
  blue: "#4ea3ff",
  green: "#4ade80",
};

export function resolveObjectiveConfig(
  id: string,
  variant: NonNullable<ObjectiveBeacon3DProps["variant"]>,
  objectiveColor: "red" | "blue" | "green",
  objectiveKind: ObjectiveKind | undefined,
) {
  const resolvedKind: ObjectiveKind =
    objectiveKind ?? (id === "q2-black-book" ? "black_book" : "token");
  const ringColor =
    variant === "exit" || resolvedKind === "beacon"
      ? "#f4c862"
      : resolvedKind === "black_book"
        ? "#ff5240"
        : OBJECTIVE_RING_COLOR[objectiveColor];
  const sealKind: ObjectiveSealKind | null =
    variant === "cart"
      ? null
      : variant === "exit"
        ? "exit"
        : resolvedKind === "black_book"
          ? "black_book"
          : resolvedKind === "beacon"
            ? "beacon"
            : objectiveColor;
  const glbAsset =
    variant === "cart"
      ? getEnvironmentAsset("carroca")
      : variant === "exit"
        ? null
        : resolvedKind === "black_book"
          ? getPieceAsset("objetivo-livro-negro")
          : resolvedKind === "beacon"
            ? getPieceAsset("farol-vigilia")
            : null;
  return { resolvedKind, ringColor, sealKind, glbAsset };
}

export function useBeaconAnimation(params: {
  readonly shouldAnimateFlame: boolean;
  readonly shouldAnimateBook: boolean;
  readonly visual: BeaconVisualState;
  readonly enablePointLight: boolean;
  readonly flameRef: React.RefObject<THREE.Group | null>;
  readonly bookRef: React.RefObject<THREE.Group | null>;
  readonly lightRef: React.RefObject<THREE.PointLight | null>;
}) {
  const {
    shouldAnimateFlame,
    shouldAnimateBook,
    visual,
    enablePointLight,
    flameRef,
    bookRef,
    lightRef,
  } = params;
  const invalidate = useThree((store) => store.invalidate);
  const phaseRef = useRef(0);

  useEffect(() => {
    invalidate();
  });

  useFrame((_, delta) => {
    if (!shouldAnimateFlame && !shouldAnimateBook) return;
    phaseRef.current += delta * (shouldAnimateFlame ? visual.pulseSpeed : 1.6);
    if (shouldAnimateFlame) {
      const pulse = 1 + Math.sin(phaseRef.current) * 0.09;
      if (flameRef.current) {
        flameRef.current.scale.set(pulse, 1 + Math.cos(phaseRef.current * 1.4) * 0.12, pulse);
        flameRef.current.rotation.y += delta * 0.9;
      }
      if (lightRef.current && enablePointLight) {
        lightRef.current.intensity =
          visual.lightIntensity * (0.9 + Math.sin(phaseRef.current * 1.3) * 0.12);
      }
    }
    if (shouldAnimateBook && bookRef.current) {
      bookRef.current.position.y = 0.26 + Math.sin(phaseRef.current) * 0.045;
      bookRef.current.rotation.y += delta * 0.35;
    }
    invalidate();
  });
}

interface ObjectiveBeaconVisualsProps {
  readonly sealKind: ObjectiveSealKind | null;
  readonly resolvedKind: ObjectiveKind;
  readonly status: ObjectiveBeacon3DProps["status"];
  readonly hovered: boolean;
  readonly tileSize: number;
  readonly zone: ObjectiveBeacon3DProps["zone"];
  readonly enablePointLight: boolean;
  readonly showBeaconFlame: boolean;
  readonly animate: boolean;
  readonly glbAsset: ReturnType<typeof resolveObjectiveConfig>["glbAsset"];
  readonly mats: ReturnType<typeof useBeaconMaterials>;
  readonly visual: BeaconVisualState;
  readonly bookRef: React.RefObject<THREE.Group | null>;
  readonly flameRef: React.RefObject<THREE.Group | null>;
  readonly lightRef: React.RefObject<THREE.PointLight | null>;
}

function ObjectiveBeaconModel(props: {
  readonly glbAsset: NonNullable<ReturnType<typeof resolveObjectiveConfig>["glbAsset"]>;
  readonly resolvedKind: ObjectiveKind;
  readonly bookRef: React.RefObject<THREE.Group | null>;
  readonly mats: ReturnType<typeof useBeaconMaterials>;
}) {
  return (
    <GltfPieceModel
      previewPath={props.glbAsset.path}
      scale={props.glbAsset.scale}
      yOffset={props.glbAsset.yOffset}
      fallback={
        props.resolvedKind === "black_book" ? (
          <ProceduralBlackBookFallback
            bookRef={props.bookRef}
            bookCoverMaterial={props.mats.bookCoverMaterial}
            bookPagesMaterial={props.mats.bookPagesMaterial}
            bookClaspMaterial={props.mats.bookClaspMaterial}
          />
        ) : (
          <ProceduralBeaconFallback
            baseMaterial={props.mats.baseMaterial}
            metalMaterial={props.mats.metalMaterial}
          />
        )
      }
    />
  );
}

export function ObjectiveBeaconVisuals(props: ObjectiveBeaconVisualsProps) {
  return (
    <>
      {props.sealKind && (
        <ObjectiveSealAura
          kind={props.sealKind}
          active={
            props.resolvedKind === "beacon" ? props.status !== "unlit" || props.hovered : true
          }
          highlighted={props.hovered || props.status === "lit" || props.status === "completed"}
          tileSize={props.tileSize}
          zoneBounds={{ width: props.zone.width, depth: props.zone.depth }}
          enablePointLight={props.enablePointLight && !props.showBeaconFlame}
          animate={props.animate}
        />
      )}
      {props.glbAsset && (
        <ObjectiveBeaconModel
          glbAsset={props.glbAsset}
          resolvedKind={props.resolvedKind}
          bookRef={props.bookRef}
          mats={props.mats}
        />
      )}
      {props.showBeaconFlame && (
        <group ref={props.flameRef} position={[0, 0.48, 0]}>
          <mesh
            geometry={props.mats.pool.geometries.beaconFlame}
            material={props.mats.flameMaterial}
          />
          <mesh
            geometry={props.mats.pool.geometries.beaconInnerFlame}
            material={props.mats.flameMaterial}
            position={[0, 0.1, 0]}
          />
        </group>
      )}
      {props.enablePointLight && props.showBeaconFlame && props.visual.lightIntensity > 0 && (
        <pointLight
          ref={props.lightRef}
          position={[0, 0.95, 0]}
          color={props.visual.lightColor}
          intensity={props.visual.lightIntensity}
          distance={props.visual.lightDistance}
          decay={2}
        />
      )}
    </>
  );
}
