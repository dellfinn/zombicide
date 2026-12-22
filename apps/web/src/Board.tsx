import { maps } from "./maps";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useMemo, useState, useLayoutEffect } from "react";
import * as T from "three";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "./visual/renderer/webgpuRenderer";

function createBoardRenderer(defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) {
  return createVigiliaWebGpuRenderer({
    canvas: resolveR3fCanvas(defaultProps.canvas),
    antialias: true,
    alpha: true,
    shadows: true,
  });
}

type Props = { level: number; selected: number; onSelect: (i: number) => void };
const pi = Math.PI;
const zones = Array.from({ length: 9 }, (_, i) => [((i % 3) - 1) * 5, (Math.floor(i / 3) - 1) * 5]);

// Batch the static scenery by primitive, keeping the same draw cost across maps.
function diorama(level: number) {
  let seed = level + 13;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const choose = (a: string[]) => a[Math.floor(random() * a.length)];
  const shapes = {
    box: new T.BoxGeometry(),
    drum: new T.CylinderGeometry(1, 1, 1, 12),
    cone: new T.ConeGeometry(1, 1, 7),
    roof: new T.ConeGeometry(1, 1, 4).rotateY(pi / 4),
    rock: new T.DodecahedronGeometry(1),
    gem: new T.OctahedronGeometry(1),
  };
  type Shape = keyof typeof shapes;
  const batches = new Map<Shape, { matrix: T.Matrix4; color: T.Color }[]>();
  const cursor = new T.Object3D();
  const pivot = new T.Matrix4();
  function piece(
    shape: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
    pitch = 0,
  ) {
    cursor.position.set(x, y, z);
    cursor.rotation.set(pitch, yaw, roll, "YXZ");
    cursor.scale.set(w, h, d);
    cursor.updateMatrix();
    if (!batches.has(shape)) batches.set(shape, []);
    batches
      .get(shape)!
      .push({ matrix: cursor.matrix.clone().premultiply(pivot), color: new T.Color(color) });
  }
  const box = piece.bind(null, "box");
  const drum = (color: string, x: number, y: number, z: number, r: number, h: number) => {
    piece("drum", color, x, y, z, r, h, r);
  };
  const wood = "#523728",
    brass = "#d4a65a",
    iron = "#26303b",
    stone = "#818181",
    light = "#ffca66";
  box("#291e1a", 0, -0.52, 0, 15.7, 0.9, 15.7);
  box(brass, 0, -0.42, 0, 15.76, 0.08, 15.76);
  for (const s of [-1, 1]) {
    box(wood, 0, -0.06, s * 7.67, 15.7, 0.2, 0.32);
    box(wood, s * 7.67, -0.06, 0, 0.32, 0.2, 15.7);
    for (let i = -3; i <= 3; i++) {
      drum(brass, i * 2.5, 0.05, s * 7.67, 0.069, 0.055);
      drum(brass, s * 7.67, 0.05, i * 2.5, 0.069, 0.055);
    }
  }
  function tree(x: number, z: number, h: number) {
    drum(wood, x, h * 0.21, z, 0.12, h * 0.42);
    for (let i = 0; i < 3; i++) {
      const r = h * (0.29 - 0.055 * i);
      piece(
        "cone",
        ["#183632", "#25534a", "#417465"][i],
        x,
        h * (0.44 + i * 0.21),
        z,
        r,
        h * 0.51,
        r,
        i,
      );
    }
  }
  function tower(x: number, z: number, h: number) {
    const roof = choose(["#854234", "#9b5039", "#324759"]);
    box(stone, x, h / 2, z, 2.3, h, 2.3);
    box("#aa906e", x, h * 0.75, z, 2.45, h * 0.46, 2.45);
    for (const y of [0.15, h * 0.52, h]) box(wood, x, y, z, 2.56, 0.17, 2.56);
    for (const s of [-1, 1]) {
      for (const a of [-1, 0, 1]) {
        box(wood, x + s * 1.22, h * 0.75, z + a * 1.16, 0.12, h * 0.52, 0.12);
        box(wood, x + a * 1.16, h * 0.75, z + s * 1.22, 0.12, h * 0.52, 0.12);
      }
      for (const a of [-0.58, 0.58]) {
        box(light, x + a, h * 0.76, z + s * 1.24, 0.39, 0.45, 0.06);
        box(light, x + s * 1.24, h * 0.76, z + a, 0.06, 0.45, 0.39);
        box(wood, x + a, h * 0.76, z + s * 1.28, 0.05, 0.46, 0.04);
      }
    }
    box(wood, x, 0.58, z + 1.16, 0.74, 1.16, 0.08);
    for (let j = 0; j < 4; j++) {
      const r = 2.14 - j * 0.44;
      piece("roof", j % 2 ? roof : "#633632", x, h + 0.78 + j * 0.15, z, r, r * 0.74, r);
    }
    box(stone, x + 0.73, h + 0.75, z - 0.59, 0.47, 1.5, 0.5);
    box(iron, x + 0.73, h + 1.52, z - 0.59, 0.58, 0.15, 0.62);
    drum(brass, x, h + 1.7, z, 0.063, 0.6);
    box("#b52f27", x + 0.34, h + 1.86, z, 0.65, 0.32, 0.06);
  }
  function lantern(x: number, z: number) {
    drum(iron, x, 0.83, z, 0.075, 1.66);
    drum(brass, x, 1.57, z, 0.21, 0.13);
    piece("gem", "#ffb730", x, 1.86, z, 0.23, 0.42, 0.23);
    piece("cone", iron, x, 2.16, z, 0.29, 0.32, 0.29);
  }
  zones.forEach(([x, z], i) => {
    const tile = maps[level - 1][i];
    seed = 101 + tile.id;
    pivot
      .makeTranslation(x, 0, z)
      .multiply(new T.Matrix4().makeRotationY((tile.rotation * pi) / 2))
      .multiply(new T.Matrix4().makeTranslation(-x, 0, -z));
    const corner = i % 2 === 0 && i !== 4;
    const paving = corner
      ? ["#414c40", "#58634b", "#576048"]
      : ["#696969", "#73716a", "#625f59", "#7c7973", "#63696b"];
    box("#343333", x, -0.04, z, 4.98, 0.1, 4.98);
    for (let r = 0; r < 12; r++)
      for (let c = 0; c < 8; c++) {
        box(
          choose(paving),
          x + (c - 3.5) * 0.62,
          0.027,
          z + (r - 5.5) * 0.414,
          0.597,
          0.045 + random() * 0.04,
          0.393,
          random() * 0.028,
        );
      }
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        box(brass, x + a * 2.31, 0.09, z + b * 2.31, 0.18, 0.03, 0.18, pi / 4);
      }
    if (corner) {
      if (tile.face === "B") {
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++) tree(x + a * 1.37, z + b * 1.41, 1.45 + random() * 1.86);
      } else {
        tower(x, z, z > 0 ? 2.07 : 2.7);
        tree(x + Math.sign(x) * 1.72, z + 0.97, 1.95);
      }
      lantern(x - Math.sign(x) * 1.85, z - Math.sign(z) * 1.83);
      for (let j = 0; j < 18; j++) {
        const r = 0.1 + random() * 0.31;
        piece(
          "rock",
          choose(["#3f593a", "#75834d", "#344932"]),
          x + random() * 4 - 2,
          0.18,
          z + (j % 2 ? 1 : -1) * 1.88,
          r,
          r * 0.88,
          r,
        );
      }
    } else if (i === 4) {
      drum(stone, 0, 0.21, 0, 1.37, 0.3);
      drum("#245962", 0, 0.38, 0, 1.14, 0.04);
      for (let j = 0; j < 12; j++)
        box(
          "#999285",
          1.24 * Math.sin((j * pi) / 6),
          0.45,
          1.24 * Math.cos((j * pi) / 6),
          0.63,
          0.24,
          0.25,
          (j * pi) / 6,
        );
      drum(stone, 0, 0.84, 0, 0.27, 0.91);
      drum("#b7ac95", 0, 1.26, 0, 0.6, 0.16);
      piece("gem", "#49d8c7", 0, 1.87, 0, 0.34, 0.61, 0.34);
    } else {
      const side = i < 4 ? -1 : 1;
      for (let j = 0; j < 3; j++) {
        const bx = x + side * (1.69 - 0.62 * (j % 2)),
          bz = z + side * (1.73 - 0.63 * Math.floor(j / 2));
        drum("#895431", bx, 0.44, bz, 0.3, 0.76);
        for (const y of [0.2, 0.65]) drum(iron, bx, y, bz, 0.31, 0.1);
      }
    }
  });
  pivot.identity();
  function pawn(x: number, z: number, kind: "warrior" | "ranger" | "dead") {
    const foe = kind === "dead",
      ranger = kind === "ranger";
    const accent = foe ? "#c52c39" : ranger ? "#26c8ae" : "#f7b538";
    const coat = foe ? "#762535" : ranger ? "#147568" : "#a57131";
    const skin = foe ? "#99ac75" : "#d3a580";
    drum(iron, x, 0.15, z, 0.69, 0.16);
    drum(accent, x, 0.245, z, 0.67, 0.08);
    drum("#393737", x, 0.296, z, 0.55, 0.04);
    for (const s of [-1, 1]) {
      box(iron, x + s * 0.17, 0.54, z, 0.22, 0.49, 0.3);
      piece("rock", foe ? skin : accent, x + s * 0.35, 1.12, z, 0.21, 0.22, 0.23);
      box(
        foe ? skin : coat,
        x + s * 0.39,
        0.99,
        z + 0.24,
        0.17,
        0.18,
        0.68,
        0,
        0,
        foe ? -0.23 : 0.54,
      );
    }
    drum(coat, x, 0.97, z, 0.34, 0.65);
    drum(wood, x, 0.82, z, 0.36, 0.1);
    piece("rock", foe ? skin : ranger ? coat : "#b2b9bc", x, 1.58, z, 0.38, 0.4, 0.38);
    box(foe ? "#453e31" : iron, x, 1.55, z + 0.31, 0.48, 0.16, 0.09);
    for (const s of [-1, 1])
      box(foe ? "#ff432c" : light, x + s * 0.11, 1.56, z + 0.363, 0.08, 0.06, 0.04);
    if (!foe) {
      box(wood, x + 0.52, 1.21, z + 0.46, 0.085, 1.92, 0.085);
      if (ranger) piece("gem", accent, x + 0.52, 2.25, z + 0.46, 0.19, 0.37, 0.19);
      else {
        box("#ecf3ff", x + 0.52, 1.76, z + 0.46, 0.18, 1.21, 0.11);
        box(brass, x + 0.52, 1.16, z + 0.46, 0.55, 0.1, 0.14);
        piece("rock", brass, x - 0.41, 1, z + 0.51, 0.42, 0.5, 0.14);
        piece("rock", iron, x - 0.41, 1, z + 0.57, 0.33, 0.41, 0.12);
        box(accent, x, 1.99, z - 0.05, 0.13, 0.27, 0.51);
      }
    }
  }
  pawn(-0.86, 5, "warrior");
  pawn(0.86, 5, "ranger");
  for (const i of [1, 3, 5]) {
    const [x, z] = zones[i];
    pawn(x, z, "dead");
  }
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({ flatShading: true });
  batches.forEach((items, shape) => {
    const mesh = new T.InstancedMesh(shapes[shape], material, items.length);
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
  });
  return group;
}

function Scene({ level, selected, onSelect }: Props) {
  const [hover, setHover] = useState(-1);
  const town = useMemo(() => diorama(level), [level]);
  const size = useThree((s) => s.size);
  const fit = Math.min(size.width / 21, size.height / 19.2);
  const getThree = useThree((s) => s.get);
  useLayoutEffect(() => {
    const cam = getThree().camera;
    cam.zoom = fit;
    cam.updateProjectionMatrix();
  }, [getThree, fit]);
  return (
    <>
      <OrbitControls
        makeDefault
        enablePan={false}
        minZoom={fit * 0.65}
        maxZoom={fit * 3}
        maxPolarAngle={1.23}
        target={[0, 0.75, 0]}
      />
      <hemisphereLight args={["#fff4ea", "#b0bbdc", 1.7]} />
      <directionalLight
        position={[-8, 15, 6]}
        intensity={2.25}
        color="#ffebc4"
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-normalBias={0.032}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={13}
        shadow-camera-bottom={-13}
      />
      <primitive object={town} />
      {zones.map(([x, z], i) => (
        <group key={`${x},${z}`} position={[x, 0.106, z]}>
          <mesh
            rotation-x={-pi / 2}
            onPointerOver={() => {
              setHover(i);
            }}
            onPointerOut={() => {
              setHover(-1);
            }}
            onClick={(event) => {
              if (event.delta < 5) onSelect(i);
            }}
          >
            <planeGeometry args={[4.99, 4.99]} />
            <meshBasicMaterial
              transparent
              depthWrite={false}
              color="#ffdc89"
              opacity={hover === i ? 0.17 : selected === i ? 0.1 : 0}
            />
          </mesh>
          {(i === selected || i === hover) &&
            [0, 1, 2, 3].map((j) => (
              <group key={j} rotation-y={(j * pi) / 2}>
                <mesh position={[0, 0.02, 2.43]}>
                  <boxGeometry args={[4.92, 0.055, 0.066]} />
                  <meshBasicMaterial color={i === selected ? "#ffcf65" : "#fce8b6"} />
                </mesh>
              </group>
            ))}
        </group>
      ))}
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <pointLight
            key={x + 3 * z}
            position={[3.15 * x, 2, 3.17 * z]}
            color="#ff922b"
            intensity={10}
            distance={4.5}
          />
        )),
      )}
    </>
  );
}

export default function Board(props: Props) {
  return (
    <Canvas
      frameloop="demand"
      orthographic
      shadows
      dpr={[1, 1.5]}
      gl={createBoardRenderer}
      camera={{ position: [5, 24, 16], near: 0.1, far: 100 }}
      style={{ cursor: "grab" }}
    >
      <Scene {...props} />
    </Canvas>
  );
}
