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
