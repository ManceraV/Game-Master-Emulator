/** Sombreadores del ambiente de mesa (GLSL de WebGL 2 vía Three.js). */

const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
`;

const UV_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/** Llama en forma de gota, con raíz azul y núcleo casi blanco. Se mezcla sumando luz. */
export const flameShader = {
  vertexShader: UV_VERTEX,
  fragmentShader: /* glsl */ `
uniform float uSway;
uniform float uPower;
uniform float uHeight;
varying vec2 vUv;
void main() {
  vec2 p = vUv - vec2(0.5, 0.2);
  float rise = max(p.y, 0.0);
  p.x -= uSway * pow(rise, 1.5) * 1.6;
  float h = rise / (0.75 * uHeight);
  float width = 0.3 * (1.0 - smoothstep(0.1, 1.0, h)) * (0.6 + 0.4 * sqrt(clamp(h * 5.0, 0.0, 1.0)));
  float d = abs(p.x) / max(width, 0.001);
  float body = (1.0 - smoothstep(0.5, 1.0, d)) * step(0.0, p.y) * (1.0 - smoothstep(0.85, 1.0, h));
  float base = 1.0 - smoothstep(0.12, 0.2, length(p * vec2(1.0, 1.3)));
  float a = max(body, base * 0.85);
  float core = (1.0 - smoothstep(0.0, 0.7, d)) * (1.0 - smoothstep(0.05, 0.55, h)) * step(-0.02, p.y);
  vec3 col = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.86, 0.58), core);
  col = mix(vec3(0.2, 0.3, 1.0), col, smoothstep(-0.06, 0.06, p.y));
  gl_FragColor = vec4(col * uPower * (1.0 + core * 2.5) * a, 1.0);
}
`,
};

/** Halo alrededor de la llama: luz que cae suave hasta cero, sin borde. */
export const haloShader = {
  vertexShader: UV_VERTEX,
  fragmentShader: /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float d = min(1.0, length(vUv - 0.5) * 2.0);
  float a = pow(1.0 - d, 3.0);
  gl_FragColor = vec4(uColor * a, 1.0);
}
`,
};

/** Capa de niebla sobre la mesa: ruido que deriva, iluminado por la vela según la distancia. */
export const fogShader = {
  vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`,
  fragmentShader: /* glsl */ `
uniform float uTime;
uniform float uDensity;
uniform float uSpeed;
uniform float uPower;
uniform vec2 uOffset;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
varying vec3 vWorld;
${NOISE}
void main() {
  vec2 p = vWorld.xz * 0.085 + uOffset;
  vec2 drift = vec2(uTime * uSpeed, uTime * uSpeed * 0.35);
  vec2 warp = vec2(fbm(p * 0.8 - drift * 0.5), fbm(p * 0.8 + vec2(3.1, 1.7) + drift * 0.3));
  float n = fbm(p + drift + 0.7 * warp);
  float a = smoothstep(0.4, 0.92, n) * uDensity;
  float d = distance(vWorld, uLightPos);
  vec3 lit = uAmbient + uLightColor * uPower / (1.0 + 0.3 * d * d);
  gl_FragColor = vec4(lit, a);
}
`,
};

/** Motas de polvo que flotan y solo brillan cerca de la vela. Se mezclan sumando luz. */
export const motesShader = {
  vertexShader: /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uSize;
uniform vec3 uLightPos;
varying float vLight;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.21 + aSeed * 40.0) * 0.6;
  p.z += cos(uTime * 0.17 + aSeed * 23.0) * 0.6;
  p.y = 0.2 + mod(p.y + uTime * 0.05 * (0.4 + aSeed), 4.6);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = distance(p, uLightPos);
  vLight = 1.0 / (1.0 + 0.45 * d * d);
  gl_PointSize = uSize * (0.6 + aSeed) / -mv.z;
}
`,
  fragmentShader: /* glsl */ `
uniform vec3 uLightColor;
uniform float uPower;
varying float vLight;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.1, 0.5, r);
  gl_FragColor = vec4(uLightColor * uPower * vLight * a, 1.0);
}
`,
};

/**
 * Paso final: la escena (en lineal) se lleva a la gama de dos colores del tema (docs/09 §4).
 * Cada píxel es una mezcla de `uLow` y `uHigh`, así que nunca sale de la gama: ese es el límite
 * que protege el contraste del texto. `uLift` sube las sombras en el tema claro.
 */
export const gradeShader = {
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tScene;
uniform vec3 uLow;
uniform vec3 uHigh;
uniform float uExposure;
uniform float uLift;
uniform float uVignette;
uniform float uAspect;
uniform float uSeed;
uniform vec2 uTexel;
varying vec2 vUv;
float hash12(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  // Desenfoque mínimo: con tan poca resolución, suaviza los bordes dentados.
  vec3 c = texture2D(tScene, vUv).rgb * 0.4;
  c += texture2D(tScene, vUv + uTexel * vec2(0.75, 0.75)).rgb * 0.15;
  c += texture2D(tScene, vUv + uTexel * vec2(-0.75, 0.75)).rgb * 0.15;
  c += texture2D(tScene, vUv + uTexel * vec2(0.75, -0.75)).rgb * 0.15;
  c += texture2D(tScene, vUv + uTexel * vec2(-0.75, -0.75)).rgb * 0.15;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Curva suave (Reinhard): se leen las sombras y la llama no se come el resto.
  float e = l * uExposure;
  float t = uLift + (1.0 - uLift) * (e / (1.0 + e));
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0;
  t *= 1.0 - uVignette * smoothstep(0.35, 1.25, length(q));
  // Grano fino: evita las bandas en los degradados oscuros.
  t += (hash12(gl_FragCoord.xy + uSeed) - 0.5) / 40.0;
  t = clamp(t, 0.0, 1.0);
  gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);
}
`,
};
