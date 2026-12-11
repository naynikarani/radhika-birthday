precision highp float;

in vec3 position;
in vec2 uv;
in vec3 aColorFrom;
in vec3 aColorTo;
in vec3 aSeed;
in float aLumaFrom;
in float aLumaTo;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uProgress;
uniform float uTime;
uniform float uDpr;
uniform vec2 uMouse;
uniform vec2 uMouseVel;
uniform float uHover;
uniform float uPulse;
uniform float uIntensity;

out vec4 vColor;
out float vGlow;

vec3 curlField(vec3 p, float t) {
  float nx = sin(p.y * 2.5 + t * 1.2) * cos(p.z * 2.1 - t * 0.9);
  float ny = sin(p.z * 2.3 - t * 1.1) * cos(p.x * 2.7 + t * 1.1);
  float nz = sin(p.x * 2.2 + t * 1.3) * cos(p.y * 2.4 + t * 0.8);
  return vec3(nx, ny, nz);
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);

  // Staggered organic emergence from the portrait surface
  float radial = length(uv - vec2(0.5));
  float stagger = clamp((p * 1.4) - (1.0 - radial) * 0.18 - aSeed.x * 0.24, 0.0, 1.0);
  float wave = sin(stagger * 3.14159265);
  float globalArc = sin(p * 3.14159265);

  float burst = clamp(pow(wave, 0.8) * uIntensity + uPulse * 0.9, 0.0, 1.5);

  float luma = mix(aLumaFrom, aLumaTo, smoothstep(0.2, 0.8, p));
  vec3 basePos = position;
  basePos.z += (luma - 0.5) * 0.16 * (1.0 - globalArc);

  // Galaxy-like 3D swirl + luminous trailing ribbons
  float galaxyAngle = aSeed.x * 6.2831853 + burst * (3.1 + aSeed.y * 2.5) + uTime * 0.35;
  vec3 radialDir = normalize(vec3(position.xy, (aSeed.z - 0.5) * 1.8) + vec3(0.0001));
  vec3 galaxySwirl = vec3(
    cos(galaxyAngle) * (0.52 + aSeed.y * 1.45),
    sin(galaxyAngle) * (0.52 + aSeed.y * 1.45),
    (aSeed.z - 0.35) * 2.7
  );

  vec3 curl = curlField(basePos * 1.1 + aSeed * 2.8, uTime * 0.85) * (0.52 + aSeed.z * 0.6);
  vec3 dreamDrift = vec3(0.0, 0.38 * sin(p * 3.14159265), 0.78 * burst);

  // Organic cursor magnetic response
  vec2 deltaMouse = uv - uMouse;
  float mouseDist = length(deltaMouse);
  float magField = exp(-mouseDist * 4.5) * uHover;
  vec3 magOffset = vec3(
    normalize(deltaMouse + vec2(0.0001)) * magField * 0.36 + uMouseVel * magField * 1.35,
    magField * 0.62
  );
  magOffset.xy += vec2(-deltaMouse.y, deltaMouse.x) * magField * 0.58;

  vec3 displaced = basePos
    + (radialDir * 0.52 + galaxySwirl * 0.72 + curl) * burst
    + dreamDrift
    + magOffset;

  vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Image-derived RGB + pearlescent pink, lavender & champagne highlights
  vec3 sampledRgb = mix(aColorFrom, aColorTo, smoothstep(0.18, 0.82, p));
  vec3 blush = vec3(0.96, 0.82, 0.88);
  vec3 lavender = vec3(0.79, 0.73, 0.95);
  vec3 champagne = vec3(0.91, 0.82, 0.65);

  vec3 pearlHighlight = mix(blush, lavender, aSeed.y);
  pearlHighlight = mix(pearlHighlight, champagne, smoothstep(0.6, 1.0, aSeed.z));

  vec3 finalRgb = mix(
    sampledRgb,
    mix(sampledRgb, pearlHighlight, 0.36),
    clamp(burst * 0.45 + magField * 0.35, 0.0, 0.68)
  );

  float activity = clamp(burst * 1.15 + magField * 0.95, 0.0, 1.0);
  float sparkle = 0.82 + 0.18 * sin(uTime * 4.4 + aSeed.x * 27.0);

  float perspectiveScale = 5.6 / max(0.8, -mvPosition.z);
  float baseSize = mix(1.75, 5.2, activity) * (0.75 + 0.55 * aSeed.z);
  gl_PointSize = clamp(baseSize * uDpr * perspectiveScale * sparkle, 1.5, 22.0);

  float alpha = mix(0.05, 0.96, activity) * sparkle;
  vColor = vec4(finalRgb, alpha);
  vGlow = activity;
}
