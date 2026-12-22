import { AdditiveBlending } from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { abs, exp, float, max, normalView, pow, smoothstep, uniform, uv, vec3 } from "three/tsl";

export const EVENT_TRAIL_VERTEX_SHADER = `
  varying float along;
  varying float face;
  void main() {
    along = uv.x;
    face = abs((normalMatrix*normal).z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;

export const EVENT_TRAIL_FRAGMENT_SHADER = `
  uniform float head;
  varying float along;
  varying float face;
  void main() {
    float d = head-along;
    float alpha = smoothstep(-.04,.03,d)*(1.-smoothstep(.12,1.,d));
    float core = pow(face,24.);
    float spark = exp(-abs(d)*32.);
    vec3 light = vec3(1.85,.28,.09)*pow(face,3.)*.72 + vec3(2.4,1.55,.68)*(core+spark);
    gl_FragColor = vec4(light*alpha,1.);
  }`;

export interface EventTrailMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly headUniform: { value: number };
}

/**
 * Creates a WebGPU/WebGL2-compatible TSL MeshBasicNodeMaterial for glowing projectile/wave arc trails.
 */
export function createEventTrailMaterial(): EventTrailMaterialHandles {
  const uHead = uniform(0);
  const along = uv().x;
  const face = abs(normalView.z);

  const d = uHead.sub(along);
  const alpha = smoothstep(-0.04, 0.03, d).mul(float(1.0).sub(smoothstep(0.12, 1.0, d)));
  const clampedFace = max(float(0.0), face);
  const core = pow(clampedFace, 24.0);
  const spark = exp(abs(d).negate().mul(32.0));
  const light = vec3(1.85, 0.28, 0.09)
    .mul(pow(clampedFace, 3.0))
    .mul(0.72)
    .add(vec3(2.4, 1.55, 0.68).mul(core.add(spark)));

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = light.mul(alpha);
  material.opacityNode = float(1.0);

  return { material, headUniform: uHead };
}
