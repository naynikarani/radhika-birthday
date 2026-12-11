precision highp float;

in vec4 vColor;
in float vGlow;

out vec4 fragColor;

void main() {
  vec2 cxy = gl_PointCoord - vec2(0.5);
  float r = length(cxy);
  if (r > 0.5) discard;

  // Soft pearlescent light scattering core + gentle outer halo
  float core = smoothstep(0.5, 0.04, r);
  float scattering = exp(-r * 4.8) * vGlow * 0.5;
  vec3 color = vColor.rgb + vec3(0.98, 0.91, 0.95) * scattering * 0.35;

  fragColor = vec4(color, vColor.a * core);
}
