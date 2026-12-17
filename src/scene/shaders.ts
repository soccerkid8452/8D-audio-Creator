// GLSL for the igloo scene. Structure and constants follow the reference site's materials
// (batched igloo pieces, intro "materialize" sweep, ground bounce light, mouse glow on the ground).

export const COMMON = /* glsl */ `
float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise2(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1.,0.)), f.x), mix(hash21(i+vec2(0.,1.)), hash21(i+vec2(1.,1.)), f.x), f.y);
}
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

/* ------------------------------------------------------------------ sky */
export const SKY_VERT = /* glsl */ `
void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }
`;
export const SKY_FRAG = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uIntroColor;
uniform float uProgress;
uniform float uTime;
void main(){
  vec2 suv = gl_FragCoord.xy / uRes;
  float grad = (suv.x + suv.y) * 0.5;
  grad = pow(grad, 2.0);
  vec3 col = mix(uColor2, uColor1, grad);
  // soft horizon haze
  col += vec3(0.05, 0.055, 0.07) * smoothstep(0.65, 0.25, abs(suv.y - 0.42));
  col = mix(uIntroColor, col, uProgress);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ---------------------------------------------------------------- igloo */
export const IGLOO_VERT = /* glsl */ `
${COMMON}
attribute vec3 centr;
attribute vec3 rand;
attribute float emission;
attribute float batchId;
uniform sampler2D tPieces;

varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormal;
varying float vDisplacement;
varying float vScroll;
varying float vBounce;
varying float vEmission;

void main(){
  int id = int(batchId + 0.5);
  vec4 pp = texelFetch(tPieces, ivec2(0, id), 0);
  vec4 qq = texelFetch(tPieces, ivec2(1, id), 0);
  vec4 oo = texelFetch(tPieces, ivec2(2, id), 0);

  vec3 local = position - centr;
  vec3 pos = pp.xyz + qrot(qq, local);

  vUv = uv;
  vPos = pos;
  vNormal = qrot(qq, normal);
  vEmission = emission;
  vDisplacement = oo.x;
  vScroll = oo.y;
  vBounce = pp.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;
export const IGLOO_FRAG = /* glsl */ `
${COMMON}
uniform float uTime;
uniform float uIntroMaterialize;
uniform float uBurst;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormal;
varying float vDisplacement;
varying float vScroll;
varying float vBounce;
varying float vEmission;

float triPattern(vec2 p){
  vec2 c = floor(p); vec2 f = fract(p);
  float id = hash21(c) + step(1.0, f.x + f.y) * 0.37;
  return step(0.55, fract(id * 7.31));
}

void main(){
  vec3 n = normalize(vNormal);
  vec3 L = normalize(vec3(-0.35, 0.85, 0.55));
  float ndl = dot(n, L) * 0.5 + 0.5;

  // procedural stand-in for the baked light map: cool shadow -> bright ice
  vec3 color = mix(vec3(0.42, 0.48, 0.64), vec3(0.80, 0.84, 0.93), smoothstep(0.22, 0.95, ndl));
  color *= mix(0.78, 1.0, smoothstep(-0.7, 1.3, vPos.y));
  color += pow(max(0.0, 1.0 - abs(n.y)), 3.0) * 0.015; // gentle edge tint

  vec3 blue = vec3(0.5, 0.7, 1.0);

  // exploded pieces get a brighter, flatter lightmap
  float textureMix = clamp(5.0 * vDisplacement + vScroll * 2.0, 0.0, 1.0);
  color = mix(color, color * 0.9 + 0.1, textureMix);

  // intro animation: igloo materialises bottom-up behind a glowing, triangulated front
  if (uIntroMaterialize < 1.0) {
    float front = mix(-2.0, 5.6, uIntroMaterialize);
    float introEmissive = smoothstep(front - 1.5, front, vPos.y);
    if (introEmissive > 0.9999) discard;
    float tri = triPattern(vUv * 48.0 + vec2(0.0, uTime * 0.0));
    introEmissive += clamp(introEmissive * tri * 13.0, 0.0, 1.0);
    color += introEmissive * blue;
  }

  // emission based on displacement
  float activity = clamp(vDisplacement + vScroll * 0.9 + uBurst, 0.0, 1.0);
  color += pow(vEmission, 2.0) * activity * blue;

  // idle emission
  vec3 powEmission = pow(vEmission, 8.0) * blue * 0.5;
  color += powEmission * (sin(vPos.x - uTime * 1.0 + 3.2) * 0.5 + 0.5);

  // inside glow on faces furthest from camera
  color += max(0.0, smoothstep(0.0, 2.0, vPos.x * 0.5 - vPos.z * 0.5)) * powEmission;

  // fake SSS from sunlight
  color += (vPos.x * 0.1 + 0.4) * 0.3 * min(vPos.y + 0.5, 1.0) * 0.25;

  color = clamp(color, vec3(0.0), vec3(1.0)) * 0.9;

  // ground bounce
  color += (1.0 - smoothstep(-1.5, 1.0, vPos.y)) * vBounce * vec3(0.8, 0.9, 1.0) * 0.25;

  gl_FragColor = vec4(color, 1.0);
}
`;

/* -------------------------------------------------------------- terrain */
export const TERRAIN_VERT = /* glsl */ `
attribute float faceRand;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRand;
varying vec3 vMv;
void main(){
  vRand = faceRand;
  vNormal = normal;
  vWorld = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vMv = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
export const TERRAIN_FRAG = /* glsl */ `
${COMMON}
uniform float uTime;
uniform float uProgress;
uniform float uProgress2;
uniform float uAlpha;
uniform vec3 uMouse;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uFog;
uniform float uGlow;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vRand;
varying vec3 vMv;

void main(){
  if (uAlpha < 0.01) discard;
  vec3 n = normalize(vNormal);
  vec3 L = normalize(vec3(-0.35, 0.85, 0.55));
  float ndl = clamp(dot(n, L), 0.0, 1.0);
  vec3 base;

#ifdef GROUND
  base = mix(vec3(0.58, 0.62, 0.73), vec3(0.80, 0.83, 0.91), smoothstep(0.25, 1.0, ndl));
  // igloo shadow
  float sh = 1.0 - smoothstep(0.6, 3.9, length(vWorld.xz - vec2(0.9, -0.6)));
  base *= 1.0 - 0.32 * sh;
  // warm-cold light spilling out of the igloo
  float spill = exp(-length(vWorld.xz) * 0.5);
  base += vec3(0.30, 0.46, 0.85) * spill * 0.16 * (sin(vWorld.x - uTime + 3.2) * 0.5 + 0.5) * uGlow;
  // cursor glow
  float mg = (1.0 - clamp(distance(uMouse.xz, vWorld.xz), 0.0, 5.0) / 5.0) * smoothstep(-0.5, 2.0, uMouse.y);
  mg *= 1.0 - clamp(length(vWorld), 0.0, 9.0) / 9.0;
  base += vec3(0.35, 0.5, 0.8) * mg * 0.55;
  // wind streaks
  float w = noise2(vec2(vWorld.x * 0.55 + uTime * 0.35, vWorld.z * 2.6));
  base += (w - 0.5) * 0.05;
#else
  base = mix(uColor2, uColor1, smoothstep(0.0, 1.0, ndl * 0.75 + vWorld.y * 0.1));
  base *= 0.96 + 0.08 * ndl;
#endif

  base += (vRand - 0.5) * 0.045;

  // distance fog toward the sky
  float fd = length(vMv);
  base = mix(base, uFog, smoothstep(16.0, 52.0, fd) * 0.6);
#ifdef GROUND
  base = mix(base, uFog, smoothstep(8.0, 12.0, length(vWorld.xz)) * 0.85);
#endif

  // intro: triangles pop in along an expanding wave, trailing a blue edge
  float dist = length(vWorld.xz) / 32.0;
  float wv = uProgress * 1.75 - dist * 1.4 - vRand * 0.28;
  float vis = smoothstep(0.0, 0.05, wv);
  if (vis < 0.01) discard;
  float edge = (1.0 - smoothstep(0.05, 0.42, wv)) * vis;
  base += vec3(0.25, 0.38, 0.65) * edge * 0.5;
  base = mix(vec3(dot(base, vec3(0.333))) * 1.03, base, uProgress2);

  gl_FragColor = vec4(base, 1.0);
}
`;

/* -------------------------------------------------- outline + cage lines */
export const LINE_VERT = /* glsl */ `
varying vec3 vWorld;
void main(){
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
export const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uIntro;
uniform float uGhost;
uniform float uTime;
varying vec3 vWorld;
void main(){
  float front = mix(-2.0, 5.6, uIntro);
  float above = smoothstep(front - 0.4, front + 0.5, vWorld.y);
  float band = exp(-pow((vWorld.y - front) / 0.35, 2.0));
  float a = (above * 0.38 + band * 0.9) * uAlpha;
  a += uGhost * (0.16 + 0.1 * sin(uTime * 1.3 + vWorld.y * 2.0 + vWorld.x));
  gl_FragColor = vec4(uColor, a);
}
`;
export const CAGE_FRAG = /* glsl */ `
uniform float uProgress;
uniform float uAlpha;
varying vec3 vWorld;
void main(){
  float d = length(vWorld.xz);
  float ring = exp(-pow((d - uProgress * 36.0) / 4.0, 2.0));
  float ring2 = exp(-pow((d - uProgress * 36.0 + 6.0) / 2.0, 2.0)) * 0.4;
  float a = (ring + ring2) * uAlpha * 2.4 + uAlpha * 0.22 * (1.0 - smoothstep(8.0, 30.0, d));
  a *= 1.0 - smoothstep(0.0, 1.0, abs(vWorld.y - 1.0) / 6.0) * 0.4;
  gl_FragColor = vec4(0.82, 0.88, 1.0, a);
}
`;

/* ------------------------------------------------------ intro particles */
export const DIGIT_VERT = /* glsl */ `
uniform float uSize;
varying vec3 vWorld;
void main(){
  vWorld = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  gl_PointSize = uSize;
}
`;
export const DIGIT_FRAG = /* glsl */ `
uniform sampler2D tNumbers;
uniform float uProgress;
uniform float uAlpha;
varying vec3 vWorld;
void main(){
  vec2 uv = gl_PointCoord.xy;
  uv.y = 1.0 - uv.y;
  float offset = length(vWorld);
  float row = clamp(floor(uProgress * 4.0 * 12.0 - offset), 0.0, 31.0);
  uv.y = (uv.y + row) / 32.0;
  float glyph = texture2D(tNumbers, uv).r;
  float shock = 1.0 - smoothstep(0.0, 5.0, offset - uProgress * 20.0);
  shock *= smoothstep(0.0, 4.0, uProgress * 20.0 - offset + 4.0);
  float a = glyph * shock * uAlpha * 0.6;
  gl_FragColor = vec4(vec3(1.0), a);
}
`;

/* ----------------------------------------------------------------- snow */
export const SNOW_VERT = /* glsl */ `
uniform float uTime;
uniform float uSize;
uniform float uAlpha;
attribute vec4 aSeed;
varying float vAlpha;
void main(){
  vec3 p = position;
  float H = 15.0;
  p.y = mod(p.y - uTime * (0.45 + aSeed.x * 0.9), H) - 2.5;
  p.x = mod(p.x + uTime * 0.45 + 18.0, 36.0) - 18.0 + sin(uTime * 0.35 + aSeed.y * 6.283) * 0.9;
  p.z += cos(uTime * 0.28 + aSeed.z * 6.283) * 0.9;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  gl_PointSize = clamp(uSize * (0.35 + aSeed.w * 0.8) * (16.0 / depth), 1.0, uSize * 1.6);
  vAlpha = uAlpha * (0.3 + 0.5 * aSeed.w) * smoothstep(70.0, 14.0, depth) * smoothstep(1.0, 4.0, depth);
}
`;
export const SNOW_FRAG = /* glsl */ `
varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d);
  gl_FragColor = vec4(vec3(1.0), a * vAlpha * 0.9);
}
`;

/* ----------------------------------------------------------- grade pass */
export const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as unknown },
    uTime: { value: 0 },
    uGrade: { value: 0 },
    uFlash: { value: 0 },
    uRes: { value: [1, 1] },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrade;
    uniform float uFlash;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r = length(c);
      // faint chromatic fringe toward the edges
      vec2 off = c * r * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // cool, slightly lifted grade
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(l) * vec3(0.96, 0.985, 1.04) + (col - l) * 1.06, uGrade);
      // vignette
      col *= mix(1.0, smoothstep(0.95, 0.25, r) * 0.28 + 0.72, uGrade);
      // grain
      col += (h(vUv * 1000.0 + fract(uTime) * 91.0) - 0.5) * 0.028;
      col *= mix(1.0, 0.88, uGrade);
      col += uFlash * vec3(0.9, 0.95, 1.0);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
