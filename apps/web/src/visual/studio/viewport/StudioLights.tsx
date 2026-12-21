import type { StudioLightingPresetId } from "../studioCatalog";

export function StudioLights({ preset }: { readonly preset: StudioLightingPresetId }) {
  if (preset === "tabletop") {
    return (
      <>
        <hemisphereLight args={["#e8d5b8", "#2a2e3d", 1.4]} />
        <directionalLight
          args={["#ffcf8f", 2.8]}
          position={[4, 6, 4]}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight args={["#76a5e0", 1.25]} position={[-4, 3, -3]} />
        <pointLight args={["#ff9f4a", 1.4, 8]} position={[1.8, 1.4, 1.6]} />
      </>
    );
  }

  if (preset === "contrast") {
    return (
      <>
        <ambientLight intensity={0.35} />
        <directionalLight
          args={["#ffffff", 3.4]}
          position={[3.5, 5, 3]}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight args={["#6ea6ff", 1.8]} position={[-3.5, 2.2, -3.5]} />
      </>
    );
  }

  return (
    <>
      <hemisphereLight args={["#f5ede0", "#404554", 2.2]} />
      <directionalLight
        args={["#fff1dc", 2.6]}
        position={[3.2, 5.2, 3.6]}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight args={["#b8d4f4", 1.5]} position={[-3.5, 2.5, -2.5]} />
      <directionalLight args={["#ffe3ba", 0.9]} position={[0, 3.5, -4]} />
    </>
  );
}
