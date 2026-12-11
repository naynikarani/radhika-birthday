import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSparkleTexture, seededRandom } from '../../utils/deviceTier';

interface CandleSystemProps {
  lit: boolean;
  onToggleCandles: () => void;
}

const FLAME_VERT = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uPhase;

void main() {
  vUv = uv;
  vec3 pos = position;
  float sway = sin(uTime * 5.2 + uPhase + uv.y * 4.0) * 0.032 * uv.y;
  pos.x += sway;
  pos.z += cos(uTime * 4.1 + uPhase) * 0.02 * uv.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const FLAME_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uPhase;
uniform float uOpacity;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // Teardrop flame SDF
  float taper = mix(1.0, 2.6, vUv.y);
  float d = length(vec2(p.x * taper, (vUv.y - 0.36) * 1.35));
  float flame = smoothstep(0.62, 0.05, d);

  float flicker = 0.85 + 0.15 * sin(uTime * 11.0 + uPhase * 5.0);
  vec3 innerCore = vec3(1.0, 0.98, 0.86);
  vec3 midGold = vec3(1.0, 0.78, 0.28);
  vec3 outerRose = vec3(0.95, 0.42, 0.18);

  vec3 col = mix(outerRose, midGold, smoothstep(0.15, 0.55, flame));
  col = mix(col, innerCore, smoothstep(0.55, 0.92, flame));

  float alpha = flame * flicker * uOpacity;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col * 1.45, alpha);
}
`;

const CANDLE_POSITIONS: readonly [number, number, number][] = [
  [0, 1.45, 0.55],
  [0.52, 1.45, 0.17],
  [0.32, 1.45, -0.45],
  [-0.32, 1.45, -0.45],
  [-0.52, 1.45, 0.17],
];

export function CandleSystem({ lit, onToggleCandles }: CandleSystemProps) {
  const lightRef = useRef<THREE.PointLight | null>(null);
  const smokeRef = useRef<THREE.Points | null>(null);
  const smokeMatRef = useRef<THREE.PointsMaterial | null>(null);
  const flameRefs = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const smokeProgressRef = useRef(0);

  const flameUniformSets = useMemo(
    () =>
      CANDLE_POSITIONS.map((_, idx) => ({
        uTime: { value: 0 },
        uPhase: { value: idx * 1.37 },
        uOpacity: { value: 1 },
      })),
    [],
  );

  // Rising smoke particle pool per candle
  const { smokeGeo, smokeBasePositions } = useMemo(() => {
    const count = CANDLE_POSITIONS.length * 16;
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);

    for (let c = 0; c < CANDLE_POSITIONS.length; c += 1) {
      const candle = CANDLE_POSITIONS[c]!;
      for (let s = 0; s < 16; s += 1) {
        const idx = (c * 16 + s) * 3;
        base[idx] = candle[0] + (seededRandom(idx + 1) - 0.5) * 0.06;
        base[idx + 1] = candle[1] + 0.54 + s * 0.08;
        base[idx + 2] = candle[2] + (seededRandom(idx + 2) - 0.5) * 0.06;

        positions[idx] = base[idx]!;
        positions[idx + 1] = base[idx + 1]!;
        positions[idx + 2] = base[idx + 2]!;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    return { smokeGeo: geo, smokeBasePositions: base };
  }, []);

  useEffect(() => {
    return () => {
      smokeGeo.dispose();
    };
  }, [smokeGeo]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const targetOpacity = lit ? 1 : 0;

    for (const mat of flameRefs.current) {
      if (!mat) continue;
      mat.uniforms.uTime.value = t;
      mat.uniforms.uOpacity.value +=
        (targetOpacity - mat.uniforms.uOpacity.value) * Math.min(1, delta * 7);
    }

    if (lightRef.current) {
      const flicker = lit ? 2.8 + Math.sin(t * 14) * 0.25 + Math.cos(t * 9) * 0.2 : 0;
      lightRef.current.intensity +=
        (flicker - lightRef.current.intensity) * Math.min(1, delta * 6);
    }

    const smokeMat = smokeMatRef.current;
    const posAttr = smokeRef.current?.geometry.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute) || !smokeMat) return;

    // Animate smoke rising when candles are extinguished
    if (!lit) {
      smokeProgressRef.current = Math.min(1, smokeProgressRef.current + delta * 0.38);
      smokeMat.opacity = Math.sin(smokeProgressRef.current * Math.PI) * 0.55;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const seed = i * 0.13;
        arr[i] =
          (smokeBasePositions[i] ?? 0) +
          Math.sin(t * 2.2 + seed) * 0.08 * smokeProgressRef.current;
        arr[i + 1] =
          (smokeBasePositions[i + 1] ?? 0) + smokeProgressRef.current * 1.15;
        arr[i + 2] =
          (smokeBasePositions[i + 2] ?? 0) +
          Math.cos(t * 1.9 + seed) * 0.06 * smokeProgressRef.current;
      }
      posAttr.needsUpdate = true;
    } else {
      smokeProgressRef.current = 0;
      smokeMat.opacity = 0;
    }
  });

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onToggleCandles();
      }}
    >
      <pointLight
        ref={lightRef}
        position={[0, 2.2, 0.2]}
        color="#ffcf75"
        intensity={2.8}
        distance={10}
      />

      {CANDLE_POSITIONS.map((pos, idx) => (
        <group key={idx} position={pos}>
          {/* Candle wax cylinder */}
          <mesh position={[0, 0.23, 0]}>
            <cylinderGeometry args={[0.042, 0.046, 0.46, 18]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#f8efe0' : '#ebd3a7'}
              roughness={0.35}
              metalness={0.05}
            />
          </mesh>

          {/* Gold collar ring */}
          <mesh position={[0, 0.02, 0]}>
            <torusGeometry args={[0.055, 0.012, 8, 24]} />
            <meshStandardMaterial color="#d9bd83" metalness={0.9} roughness={0.18} />
          </mesh>

          {/* Wick */}
          <mesh position={[0, 0.48, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.06, 8]} />
            <meshStandardMaterial color="#1f1712" />
          </mesh>

          {/* Crossed shader flame planes for 3D volumetric look */}
          <mesh position={[0, 0.62, 0]}>
            <planeGeometry args={[0.2, 0.3]} />
            <shaderMaterial
              ref={(el) => {
                flameRefs.current[idx * 2] = el;
              }}
              vertexShader={FLAME_VERT}
              fragmentShader={FLAME_FRAG}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              uniforms={flameUniformSets[idx]}
            />
          </mesh>
          <mesh position={[0, 0.62, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.2, 0.3]} />
            <shaderMaterial
              ref={(el) => {
                flameRefs.current[idx * 2 + 1] = el;
              }}
              vertexShader={FLAME_VERT}
              fragmentShader={FLAME_FRAG}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              uniforms={flameUniformSets[idx]}
            />
          </mesh>
        </group>
      ))}

      <points ref={smokeRef} geometry={smokeGeo}>
        <pointsMaterial
          ref={smokeMatRef}
          map={getSparkleTexture()}
          color="#d8d2e6"
          size={0.18}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
