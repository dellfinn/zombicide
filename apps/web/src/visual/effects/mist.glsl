// Orthographic ray, from the tabletop towards the viewer. The opaque tiles
// occlude the exterior volume so the map remains legible at any zoom.
uniform highp sampler3D field;
uniform float time;
uniform vec2 halfBoard;
varying vec3 world;
float n(vec3 p) { return texture(field, p / 64.).r; }
float edge(vec2 p) {
  vec2 d = abs(p) - halfBoard;
  return length(max(d,0.)) + min(max(d.x,d.y),0.);
}

vec3 timber(vec2 p) {
  float plank = floor(p.y);
  float gap = abs(fract(p.y) - .5);
  float k = n(vec3(plank, 8., 2.));
  float curl = n(vec3(p.x*.48,p.y*2.,4.)) * .18;
  vec3 uv = vec3(p.x, p.y+curl, k*41.);
  float vein = n(uv*vec3(.85,35.,1.))*.37 + n(uv*vec3(2.,115.,1.))*.3;
  float grit = n(vec3(p*39.,0.));
  float grain = .43 + vein + .2*k + .22*grit;
  grain *= 1. - .78*smoothstep(.48,.50,gap);
  return vec3(.092,.049,.029) * grain * grain;
}

void main() {
  float dist = edge(world.xz);
  vec3 wood = timber(world.xz) * (.12+.88*smoothstep(-.1,1.3,dist));
  vec3 eye = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
  vec3 stepRay = eye * (.34/max(.38,eye.y));
  vec3 p = world + stepRay*.5;
  vec3 drift = vec3(time*.09,0.,time*.038);
  float fog = 0.;
  for (int i=0; i<8; ++i) {
    vec3 q = p*vec3(.93,1.26,.93) - drift;
    float cloud = .55*n(q) + .28*n(q*2.7+drift) + .12*n(q*7.4) + .05*n(q*17.);
    float density = smoothstep(.35,.74,cloud) * smoothstep(-.15,1.7,edge(p.xz));
    fog += (1.-fog)*density*.41;
    p += stepRay;
  }
  float depth = smoothstep(-3.,5.,-world.z);
  vec3 sky = mix(vec3(.038,.063,.084),vec3(.085,.158,.194),depth);
  vec3 color = mix(wood,sky*fog*fog+.003,clamp(fog*.95+depth*.48,0.,1.));
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
}
