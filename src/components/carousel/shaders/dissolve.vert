precision highp float;

in vec3 position;
in vec2 uv;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uProgress;
uniform float uTime;
uniform vec2 uMouse;
uniform float uHover;

out vec2 vUv;

void main() {
  vUv = uv;

  // Subtle breathing depth & magnetic tilt on the floating 3D frame
  vec3 pos = position;
  float peak = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265);
  pos.z += sin(uv.x * 3.14159265 + uTime * 0.9) * 0.04 * (1.0 - peak);

  float distMouse = length(uv - uMouse);
  pos.z += exp(-distMouse * 4.5) * uHover * 0.08;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
