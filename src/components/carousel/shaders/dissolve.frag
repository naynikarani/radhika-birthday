precision highp float;

in vec2 vUv;

uniform sampler2D uTexFrom;
uniform sampler2D uTexTo;
uniform float uProgress;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;
uniform float uPulse;

out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * noise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return value;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);

  // Shimmering organic wave across the photograph
  float n = fbm(vUv * 4.8 + vec2(uTime * 0.07, -uTime * 0.05));
  float radial = length(vUv - vec2(0.5)) * 0.65;
  float maskField = mix(n, 1.0 - radial, 0.28);

  float outSolid = 1.0 - smoothstep(0.05, 0.50, p + (maskField - 0.5) * 0.36);
  float inSolid = smoothstep(0.50, 0.95, p + (0.5 - maskField) * 0.36);

  // Soft liquid-glass ripple near pointer
  vec2 toMouse = vUv - uMouse;
  float dist = length(toMouse);
  float ripple = exp(-dist * 6.8) * uHover * 0.008;
  vec2 warpedUv = clamp(
    vUv + normalize(toMouse + vec2(0.0001)) * ripple * sin(dist * 24.0 - uTime * 3.2),
    0.001,
    0.999
  );

  vec4 colFrom = texture(uTexFrom, warpedUv);
  vec4 colTo = texture(uTexTo, warpedUv);

  float alpha = clamp(outSolid + inSolid - uPulse * 0.48, 0.0, 1.0);
  vec3 rgb = (colFrom.rgb * outSolid + colTo.rgb * inSolid) / max(0.001, outSolid + inSolid);

  // Pearlescent blush, lavender & champagne scattering along dissolving edges
  float frontier = (smoothstep(0.0, 0.35, outSolid) * (1.0 - smoothstep(0.35, 0.92, outSolid)))
                 + (smoothstep(0.0, 0.35, inSolid) * (1.0 - smoothstep(0.35, 0.92, inSolid)));
  vec3 blush = vec3(0.96, 0.78, 0.85);
  vec3 lavender = vec3(0.79, 0.73, 0.95);
  vec3 champagne = vec3(0.91, 0.82, 0.65);
  vec3 irid = mix(blush, lavender, vUv.x * 0.7 + 0.3 * sin(uTime * 0.8));
  irid = mix(irid, champagne, 0.35);

  rgb += irid * frontier * 0.48;

  // Soft dreamy pearl edge sheen
  float edgeSheen = smoothstep(0.42, 0.78, length(vUv - 0.5)) * 0.1;
  rgb = mix(rgb, irid, edgeSheen);

  if (alpha < 0.02) discard;
  fragColor = vec4(rgb, alpha);
}
