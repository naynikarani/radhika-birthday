import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seededRandom } from '../../utils/deviceTier';

interface CloudKingdomProps {
  baseY: number;
  visible: boolean;
  reducedMotion?: boolean;
}

const CLOUD_WISP_VERT = /* glsl */ `
attribute vec2 aUv;
attribute float aSeed;
attribute float aPhase;
attribute float aOpacity;
attribute vec3 aColor;
uniform float uTime;
uniform float uMotion;
varying vec2 vUv;
varying float vSeed;
varying float vOpacity;
varying vec3 vColor;

void main() {
  vUv = aUv;
  vSeed = aSeed;
  vOpacity = aOpacity;
  vColor = aColor;

  vec3 pos = position;
  float motion = mix(0.2, 1.0, uMotion);
  pos.x += sin(uTime * 0.16 + aPhase) * 0.48 * motion;
  pos.y += cos(uTime * 0.21 + aPhase * 1.15) * 0.18 * motion;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const CLOUD_WISP_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFade;
uniform float uMotion;
varying vec2 vUv;
varying float vSeed;
varying float vOpacity;
varying vec3 vColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.54;
  for (int i = 0; i < 3; i++) {
    v += amp * noise(p);
    p = p * 2.02 + vec2(3.1, 7.4);
    amp *= 0.48;
  }
  return v;
}

void main() {
  if (uFade < 0.004) discard;
  vec2 centered = vUv - 0.5;

  // Soft wide elliptical envelope with no circular sphere silhouettes
  float ellip = length(centered * vec2(0.86, 1.38));
  float flow = uTime * 0.04 * mix(0.25, 1.0, uMotion);
  float n = fbm(vUv * vec2(3.4, 2.2) + vec2(vSeed * 5.0 + flow, -vSeed * 3.0));
  float detail = noise(vUv * 6.5 - vec2(flow * 1.4, 0.0));

  float shape = smoothstep(0.54, 0.08, ellip) * smoothstep(0.24, 0.82, n * 0.78 + detail * 0.22);
  float alpha = shape * vOpacity * uFade;
  if (alpha < 0.004) discard;

  // Sunlit pearl & warm champagne silver-lining crest on upper edges
  float rim = smoothstep(-0.18, 0.36, centered.y) * 0.55;
  vec3 crestTint = mix(vec3(1.0, 0.98, 0.96), vec3(0.95, 0.85, 0.68), detail);
  vec3 finalColor = mix(vColor, crestTint, rim * (0.45 + 0.55 * n));

  gl_FragColor = vec4(finalColor, alpha);
}
`;

/** World A: Floating Crystal Palace, Staircase, Shader Cloud Wisps & Iridescent Bubbles */
export function CloudKingdom({ baseY, visible, reducedMotion = false }: CloudKingdomProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const palaceRef = useRef<THREE.Group | null>(null);
  const bubblesRef = useRef<THREE.Group | null>(null);
  const cloudMeshRef = useRef<THREE.Mesh | null>(null);
  const cloudWispMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const fadeRef = useRef(visible ? 1 : 0);
  const matEntriesRef = useRef<Array<{ mat: THREE.Material; baseOpacity: number }>>([]);

  const stairs = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const angle = i * 0.24 - 1.2;
        const radius = 2.6 + i * 0.08;
        return {
          pos: [Math.cos(angle) * radius, -1.7 + i * 0.22, Math.sin(angle) * radius] as [
            number,
            number,
            number,
          ],
          rotY: -angle,
        };
      }),
    [],
  );

  const { cloudGeo, cloudUniforms } = useMemo(() => {
    const wispCount = 18;
    const positions = new Float32Array(wispCount * 4 * 3);
    const uvs = new Float32Array(wispCount * 4 * 2);
    const seeds = new Float32Array(wispCount * 4);
    const phases = new Float32Array(wispCount * 4);
    const opacities = new Float32Array(wispCount * 4);
    const colors = new Float32Array(wispCount * 4 * 3);
    const indices: number[] = [];

    const wispPalette = [
      new THREE.Color('#f6dce8'), // blush pink
      new THREE.Color('#c9b9f1'), // lavender
      new THREE.Color('#fff9f5'), // pearl white
      new THREE.Color('#e9d2a5'), // champagne gold mist
    ];

    const corners: ReadonlyArray<[number, number]> = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ];

    for (let i = 0; i < wispCount; i += 1) {
      const cx = (seededRandom(i * 7 + 1) - 0.5) * 15.5;
      const cy = baseY + (seededRandom(i * 7 + 2) - 0.5) * 5.8;
      const cz = -3.8 - seededRandom(i * 7 + 3) * 6.5;
      const w = 3.2 + seededRandom(i * 7 + 4) * 2.8;
      const h = 1.45 + seededRandom(i * 7 + 5) * 1.15;
      const seed = seededRandom(i * 7 + 6) * 10;
      const phase = seededRandom(i * 7 + 7) * Math.PI * 2;
      const opacity = 0.2 + seededRandom(i * 7 + 8) * 0.16;
      const col = wispPalette[i % wispPalette.length] ?? wispPalette[0];

      for (let v = 0; v < 4; v += 1) {
        const vi = i * 4 + v;
        const [lx, ly] = corners[v]!;
        positions[vi * 3] = cx + lx * w;
        positions[vi * 3 + 1] = cy + ly * h;
        positions[vi * 3 + 2] = cz;
        uvs[vi * 2] = lx + 0.5;
        uvs[vi * 2 + 1] = ly + 0.5;
        seeds[vi] = seed;
        phases[vi] = phase;
        opacities[vi] = opacity;
        colors[vi * 3] = col.r;
        colors[vi * 3 + 1] = col.g;
        colors[vi * 3 + 2] = col.b;
      }

      const b = i * 4;
      indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);

    return {
      cloudGeo: geo,
      cloudUniforms: {
        uTime: { value: 0 },
        uFade: { value: 0 },
        uMotion: { value: reducedMotion ? 0 : 1 },
      },
    };
  }, [baseY, reducedMotion]);

  useEffect(() => {
    return () => cloudGeo.dispose();
  }, [cloudGeo]);

  const bubbles = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        pos: [
          (seededRandom(i * 5 + 31) - 0.5) * 10,
          (seededRandom(i * 5 + 32) - 0.5) * 5,
          -1.5 - seededRandom(i * 5 + 33) * 4,
        ] as [number, number, number],
        radius: 0.16 + seededRandom(i * 5 + 34) * 0.28,
        phase: seededRandom(i * 5 + 35) * Math.PI * 2,
      })),
    [],
  );

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const entries: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
    root.traverse((obj) => {
      if (obj === cloudMeshRef.current) return;
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
        const stored = obj.material.userData.baseOpacity;
        const baseOpacity = typeof stored === 'number' ? stored : obj.material.opacity;
        obj.material.userData.baseOpacity = baseOpacity;
        entries.push({ mat: obj.material, baseOpacity });
        obj.material.opacity = fadeRef.current * baseOpacity;
      }
    });
    matEntriesRef.current = entries;
    root.visible = fadeRef.current > 0.004;
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    fadeRef.current += ((visible ? 1 : 0) - fadeRef.current) * Math.min(1, dt * 1.35);
    const isShown = fadeRef.current > 0.004;
    if (rootRef.current) {
      rootRef.current.visible = isShown;
    }
    if (!isShown) return;

    for (let i = 0; i < matEntriesRef.current.length; i += 1) {
      const entry = matEntriesRef.current[i];
      if (entry) {
        entry.mat.opacity = entry.baseOpacity * fadeRef.current;
      }
    }

    const t = state.clock.elapsedTime;
    const motionScale = reducedMotion ? 0.2 : 1;

    if (cloudWispMatRef.current) {
      cloudWispMatRef.current.uniforms.uTime.value = t;
      cloudWispMatRef.current.uniforms.uFade.value = fadeRef.current;
    }

    if (palaceRef.current) {
      palaceRef.current.position.y =
        baseY + 0.4 + (Math.sin(t * 0.42) * 0.14 + Math.cos(t * 0.27) * 0.06) * motionScale;
      palaceRef.current.rotation.y = Math.sin(t * 0.14) * 0.12 * motionScale;
    }

    if (bubblesRef.current) {
      bubblesRef.current.children.forEach((b, idx) => {
        const spec = bubbles[idx];
        if (!spec) return;
        b.position.y = baseY + spec.pos[1] + Math.sin(t * 0.65 + spec.phase) * 0.38 * motionScale;
        b.position.x = spec.pos[0] + Math.cos(t * 0.42 + spec.phase) * 0.22 * motionScale;
      });
    }
  });

  return (
    <group ref={rootRef}>
      {/* Floating Translucent Crystal Palace in the distant backdrop */}
      <group ref={palaceRef} position={[0, baseY + 0.4, -7.2]} scale={0.92}>
        {/* Floating crystal island base */}
        <mesh position={[0, -1.15, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[2.9, 1.8, 8]} />
          <meshPhysicalMaterial
            color="#f6dce8"
            roughness={0.22}
            metalness={0.1}
            iridescence={0.85}
            transparent
            opacity={0.55}
          />
        </mesh>

        {/* Main crystal terrace */}
        <mesh position={[0, -0.25, 0]}>
          <cylinderGeometry args={[2.9, 2.75, 0.24, 16]} />
          <meshPhysicalMaterial
            color="#fff9f5"
            roughness={0.18}
            metalness={0.15}
            iridescence={0.7}
            transparent
            opacity={0.78}
          />
        </mesh>

        {/* Central pearlescent dome & spire */}
        <mesh position={[0, 1.15, 0]}>
          <sphereGeometry args={[0.92, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshPhysicalMaterial
            color="#c9b9f1"
            emissive="#836bbd"
            emissiveIntensity={0.25}
            roughness={0.12}
            metalness={0.2}
            iridescence={1}
            transparent
            opacity={0.72}
          />
        </mesh>
        <mesh position={[0, 2.35, 0]}>
          <coneGeometry args={[0.24, 1.5, 8]} />
          <meshPhysicalMaterial
            color="#e9d2a5"
            emissive="#e9d2a5"
            emissiveIntensity={0.35}
            metalness={0.6}
            roughness={0.15}
            transparent
            opacity={0.85}
          />
        </mesh>

        {/* Glass colonnade spires */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * 1.95;
          const z = Math.sin(a) * 1.95;
          return (
            <group key={i} position={[x, 0.5, z]}>
              <mesh>
                <cylinderGeometry args={[0.11, 0.14, 1.5, 10]} />
                <meshPhysicalMaterial
                  color="#fff9f5"
                  roughness={0.12}
                  iridescence={0.9}
                  transparent
                  opacity={0.62}
                />
              </mesh>
              <mesh position={[0, 1.05, 0]}>
                <coneGeometry args={[0.2, 0.65, 8]} />
                <meshStandardMaterial
                  color={i % 2 === 0 ? '#f3c6d8' : '#b8c7f5'}
                  emissive={i % 2 === 0 ? '#f3c6d8' : '#b8c7f5'}
                  emissiveIntensity={0.35}
                  roughness={0.2}
                  metalness={0.3}
                  transparent
                  opacity={0.95}
                />
              </mesh>
            </group>
          );
        })}

        {/* Floating spiral staircase */}
        {stairs.map((step, idx) => (
          <mesh key={idx} position={step.pos} rotation={[0, step.rotY, 0]}>
            <boxGeometry args={[0.52, 0.07, 0.28]} />
            <meshPhysicalMaterial
              color="#fff9f5"
              emissive="#e9d2a5"
              emissiveIntensity={0.18}
              transparent
              opacity={0.72}
              iridescence={0.8}
            />
          </mesh>
        ))}
      </group>

      {/* Soft Layered Shader-Based Cloud Wisps */}
      <mesh ref={cloudMeshRef} geometry={cloudGeo} frustumCulled={false}>
        <shaderMaterial
          ref={cloudWispMatRef}
          vertexShader={CLOUD_WISP_VERT}
          fragmentShader={CLOUD_WISP_FRAG}
          transparent
          depthWrite={false}
          uniforms={cloudUniforms}
        />
      </mesh>

      {/* Iridescent Floating Glass Bubbles */}
      <group ref={bubblesRef}>
        {bubbles.map((b, idx) => (
          <mesh key={idx} position={[b.pos[0], baseY + b.pos[1], b.pos[2]]}>
            <sphereGeometry args={[b.radius, 20, 20]} />
            <meshPhysicalMaterial
              color="#fff9f5"
              roughness={0.04}
              metalness={0.08}
              iridescence={1}
              iridescenceIOR={1.38}
              transparent
              opacity={0.42}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
