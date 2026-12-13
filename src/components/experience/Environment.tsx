import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { HeartWish } from '../../data/messages';
import { seededRandom } from '../../utils/deviceTier';
import { CloudKingdom } from './CloudKingdom';
import { CursorRibbon } from './CursorRibbon';
import type { IntroPhase } from './IntroSequence';

interface EnvironmentProps {
  introPhase: IntroPhase;
  scrollProgress: number;
  ambientCount: number;
  celebrationActive: boolean;
  hearts: readonly HeartWish[];
  selectedHeartId: string | null;
  onSelectHeart: (heart: HeartWish) => void;
  reducedMotion: boolean;
}

const STAR_VERT = /* glsl */ `
attribute float aPhase;
attribute float aSize;
attribute float aGlint;
attribute vec3 aColor;
uniform float uTime;
uniform float uMotion;
varying vec3 vColor;
varying float vTwinkle;
varying float vGlint;

void main() {
  vColor = aColor;
  vGlint = aGlint;
  vec3 p = position;
  p.x += sin(uTime * 0.38 + aPhase) * 0.34 * uMotion;
  p.y += cos(uTime * 0.32 + aPhase * 1.2) * 0.28 * uMotion;

  float speedA = (1.1 + aSize * 0.42) * mix(0.25, 1.0, uMotion);
  float speedB = 0.52 * mix(0.25, 1.0, uMotion);
  float tw = 0.52
           + 0.28 * sin(uTime * speedA + aPhase * 3.1)
           + 0.20 * sin(uTime * speedB + aPhase * 6.7);
  vTwinkle = clamp(tw, 0.08, 1.0);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float pulseScale = 0.86 + 0.28 * vTwinkle;
  gl_PointSize = clamp((23.0 * aSize * pulseScale) / max(1.0, -mv.z), 1.4, 24.0);
}
`;

const STAR_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
varying float vTwinkle;
varying float vGlint;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  if (d > 0.5) discard;

  float core = smoothstep(0.2, 0.0, d) * 0.48;
  float glow = smoothstep(0.5, 0.04, d) * (0.45 + 0.55 * vTwinkle);

  // Subtle four-point starlight flare on brighter hero stars
  float armX = exp(-abs(c.y) * 26.0) * smoothstep(0.5, 0.03, abs(c.x));
  float armY = exp(-abs(c.x) * 26.0) * smoothstep(0.5, 0.03, abs(c.y));
  float glintMask = step(0.5, vGlint) * smoothstep(0.32, 0.98, vTwinkle);
  float flare = (armX + armY) * 0.46 * glintMask;

  vec3 tint = mix(vColor, vec3(1.0, 0.98, 0.96), clamp(core + flare, 0.0, 0.75));
  float alpha = clamp(glow + core + flare, 0.0, 1.0) * uFade;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(tint, alpha);
}
`;

const SHOOTING_STAR_VERT = /* glsl */ `
attribute vec2 aUv;
attribute vec3 aOrigin;
attribute vec3 aDir;
attribute float aCycle;
attribute float aOffset;
attribute float aLength;
attribute float aWidth;
attribute vec3 aColor;
uniform float uTime;
uniform float uMotion;
varying vec2 vUv;
varying vec3 vColor;
varying float vLife;

void main() {
  vUv = aUv;
  vColor = aColor;

  float speedScale = mix(0.45, 1.0, uMotion);
  float travelDuration = 1.65 / speedScale;
  float localT = mod(uTime + aOffset, aCycle);
  float isFlying = step(localT, travelDuration);
  float prog = clamp(localT / travelDuration, 0.0, 1.0);
  float eased = 1.0 - pow(1.0 - prog, 2.2);

  float tailCurve = sin(prog * 3.14159);
  float streakLen = aLength * (0.4 + 0.6 * tailCurve);
  vec3 headPos = aOrigin + aDir * (eased * 12.5);
  vec3 worldPos = headPos - aDir * ((1.0 - aUv.x) * streakLen);

  vec3 perp = normalize(cross(aDir, vec3(0.0, 0.0, 1.0)));
  float widthTaper = mix(0.18, 1.0, aUv.x) * aWidth;
  worldPos += perp * ((aUv.y - 0.5) * widthTaper);

  vLife = tailCurve * isFlying * mix(0.35, 1.0, uMotion);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
}
`;

const SHOOTING_STAR_FRAG = /* glsl */ `
uniform float uFade;
varying vec2 vUv;
varying vec3 vColor;
varying float vLife;

void main() {
  if (vLife < 0.01 || uFade < 0.01) discard;
  float crossProfile = exp(-pow((vUv.y - 0.5) * 4.0, 2.0));
  float tailFade = pow(clamp(vUv.x, 0.0, 1.0), 2.1);
  float headSpark = smoothstep(0.82, 1.0, vUv.x) * exp(-pow((vUv.y - 0.5) * 2.6, 2.0));

  vec3 col = mix(vColor, vec3(1.0, 0.98, 0.95), headSpark * 0.85);
  float alpha = (crossProfile * tailFade * 0.85 + headSpark * 0.65) * vLife * uFade;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const NEBULA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const NEBULA_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform float uSeed;
uniform float uMotion;
uniform float uOpacity;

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
  float amp = 0.55;
  for (int i = 0; i < 3; i++) {
    v += amp * noise(p);
    p = p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.48;
  }
  return v;
}

void main() {
  if (uFade < 0.004) discard;
  vec2 centered = vUv - 0.5;
  float r = length(centered * vec2(0.88, 1.15));
  float drift = uTime * 0.025 * mix(0.25, 1.0, uMotion);

  vec2 warp = vec2(
    fbm(vUv * 2.6 + vec2(uSeed, drift)),
    fbm(vUv * 2.6 + vec2(uSeed + 4.3, -drift * 0.8))
  );
  float n = fbm(vUv * 3.4 + warp * 0.75 + vec2(drift * 0.6, -drift * 0.4));
  float mask = smoothstep(0.52, 0.08, r) * smoothstep(0.18, 0.86, n);

  vec3 blush = vec3(0.96, 0.86, 0.91);     // #f6dce8
  vec3 lavender = vec3(0.79, 0.73, 0.95);  // #c9b9f1
  vec3 periwinkle = vec3(0.72, 0.78, 0.96);// #b8c7f5
  vec3 gold = vec3(0.91, 0.82, 0.65);      // #e9d2a5

  vec3 col = mix(lavender, blush, clamp(warp.x * 1.15, 0.0, 1.0));
  col = mix(col, periwinkle, smoothstep(0.35, 0.85, vUv.x) * 0.42);
  col = mix(col, gold, smoothstep(0.56, 0.88, n) * 0.52);

  gl_FragColor = vec4(col, mask * uOpacity * uFade);
}
`;

const CONSTELLATION_LINE_VERT = /* glsl */ `
attribute float aOrder;
attribute float aPhase;
uniform float uTime;
uniform float uMotion;
varying float vShimmer;

void main() {
  float speed = 0.65 * mix(0.25, 1.0, uMotion);
  float wave = 0.5 + 0.5 * sin(uTime * speed - aOrder * 2.8 + aPhase);
  vShimmer = 0.16 + 0.84 * wave;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CONSTELLATION_LINE_FRAG = /* glsl */ `
uniform float uFade;
varying float vShimmer;

void main() {
  float alpha = vShimmer * 0.34 * uFade;
  if (alpha < 0.005) discard;
  vec3 goldPearl = mix(vec3(0.79, 0.73, 0.95), vec3(0.91, 0.82, 0.65), vShimmer);
  gl_FragColor = vec4(goldPearl, alpha);
}
`;

const CONSTELLATION_STAR_VERT = /* glsl */ `
attribute float aPhase;
attribute vec3 aColor;
uniform float uTime;
uniform float uMotion;
varying vec3 vColor;
varying float vTwinkle;

void main() {
  vColor = aColor;
  float speed = 1.45 * mix(0.25, 1.0, uMotion);
  vTwinkle = 0.65 + 0.35 * sin(uTime * speed + aPhase);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((54.0 * (0.85 + 0.25 * vTwinkle)) / max(1.0, -mv.z), 4.0, 18.0);
}
`;

const CONSTELLATION_STAR_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
varying float vTwinkle;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  if (d > 0.5) discard;
  float core = smoothstep(0.24, 0.0, d);
  float armX = exp(-abs(c.y) * 22.0) * smoothstep(0.5, 0.04, abs(c.x));
  float armY = exp(-abs(c.x) * 22.0) * smoothstep(0.5, 0.04, abs(c.y));
  float alpha = clamp((core + (armX + armY) * 0.55) * vTwinkle, 0.0, 1.0) * uFade;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(mix(vColor, vec3(1.0, 0.98, 0.95), core * 0.7), alpha);
}
`;

/** Interactive 3D Sculpted Glass Heart */
function FloatingGlassHeart({
  heart,
  baseY,
  isSelected,
  onSelect,
}: {
  heart: HeartWish;
  baseY: number;
  isSelected: boolean;
  onSelect: (heart: HeartWish) => void;
}) {
  const ref = useRef<THREE.Mesh | null>(null);
  const scaleVecRef = useRef(new THREE.Vector3(0.92, 0.92, 0.92));
  const [hovered, setHovered] = useState(false);

  const heartGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.3);
    shape.bezierCurveTo(0, 0.55, -0.45, 0.55, -0.45, 0.22);
    shape.bezierCurveTo(-0.45, -0.08, 0, -0.25, 0, -0.5);
    shape.bezierCurveTo(0, -0.25, 0.45, -0.08, 0.45, 0.22);
    shape.bezierCurveTo(0.45, 0.55, 0, 0.55, 0, 0.3);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.06,
    });
    geo.center();
    return geo;
  }, []);

  useEffect(() => {
    return () => heartGeometry.dispose();
  }, [heartGeometry]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    m.position.y = baseY + heart.position[1] + Math.sin(t * 0.8 + heart.position[0]) * 0.16;
    m.rotation.y += delta * (hovered || isSelected ? 0.9 : 0.28);
    const s = isSelected ? 1.25 : hovered ? 1.12 : 0.92;
    scaleVecRef.current.setScalar(s);
    m.scale.lerp(scaleVecRef.current, Math.min(1, delta * 5));
  });

  return (
    <mesh
      ref={ref}
      geometry={heartGeometry}
      position={[heart.position[0], baseY + heart.position[1], heart.position[2]]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(heart);
      }}
    >
      <meshPhysicalMaterial
        color={heart.color}
        emissive={heart.color}
        emissiveIntensity={hovered || isSelected ? 0.6 : 0.25}
        roughness={0.08}
        metalness={0.12}
        iridescence={1}
        transparent
        opacity={0.78}
      />
    </mesh>
  );
}

/** World C: Celestial Planets, Pearl Moon & Interactive Glass Hearts */
function CelestialDreamscape({
  baseY,
  hearts,
  selectedHeartId,
  onSelectHeart,
}: {
  baseY: number;
  hearts: readonly HeartWish[];
  selectedHeartId: string | null;
  onSelectHeart: (h: HeartWish) => void;
}) {
  const planetRef = useRef<THREE.Group | null>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (planetRef.current) {
      planetRef.current.rotation.y += delta * 0.11;
      planetRef.current.position.y = baseY + 1.4 + Math.sin(t * 0.45) * 0.18;
    }
  });

  return (
    <group>
      {/* Pastel ringed planet */}
      <group ref={planetRef} position={[-4.8, baseY + 1.4, -5.5]}>
        <mesh>
          <sphereGeometry args={[0.72, 28, 28]} />
          <meshPhysicalMaterial
            color="#c9b9f1"
            emissive="#7259a8"
            emissiveIntensity={0.28}
            roughness={0.25}
            iridescence={0.8}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2.5, 0.3, 0]}>
          <torusGeometry args={[1.25, 0.035, 12, 72]} />
          <meshPhysicalMaterial
            color="#f6dce8"
            emissive="#e9d2a5"
            emissiveIntensity={0.35}
            roughness={0.14}
            transparent
            opacity={0.78}
          />
        </mesh>
      </group>

      {/* Glowing pearl moon */}
      <mesh position={[4.9, baseY + 1.8, -6.2]}>
        <sphereGeometry args={[0.58, 24, 24]} />
        <meshStandardMaterial
          color="#fff9f5"
          emissive="#f7d7c4"
          emissiveIntensity={0.52}
          roughness={0.35}
        />
      </mesh>

      {/* Interactive Glass Hearts */}
      {hearts.map((h) => (
        <FloatingGlassHeart
          key={h.id}
          heart={h}
          baseY={baseY}
          isSelected={selectedHeartId === h.id}
          onSelect={onSelectHeart}
        />
      ))}
    </group>
  );
}

/** World D: Surreal Luxury World (Chrome Ribbons, Pearlescent Spheres & Sculptures) */
function SurrealLuxurySculptures({ baseY }: { baseY: number }) {
  const sculptureRef = useRef<THREE.Group | null>(null);

  const ribbonCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-6.2, baseY - 0.8, -3.5),
        new THREE.Vector3(-2.6, baseY + 1.4, -4.5),
        new THREE.Vector3(0.4, baseY - 0.4, -5.0),
        new THREE.Vector3(3.2, baseY + 1.6, -4.2),
        new THREE.Vector3(6.4, baseY - 0.5, -3.6),
      ]),
    [baseY],
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (sculptureRef.current) {
      sculptureRef.current.rotation.y += delta * 0.12;
      sculptureRef.current.position.y = Math.sin(t * 0.4) * 0.14;
    }
  });

  return (
    <group>
      {/* Flowing chrome-pearl silk ribbon */}
      <mesh>
        <tubeGeometry args={[ribbonCurve, 64, 0.085, 16, false]} />
        <meshPhysicalMaterial
          color="#f6dce8"
          metalness={0.86}
          roughness={0.1}
          iridescence={1}
        />
      </mesh>

      <group ref={sculptureRef}>
        <mesh position={[-4.8, baseY + 0.6, -3.2]}>
          <torusKnotGeometry args={[0.68, 0.16, 110, 20]} />
          <meshPhysicalMaterial
            color="#e9d2a5"
            metalness={0.88}
            roughness={0.12}
            iridescence={0.85}
          />
        </mesh>

        <mesh position={[4.8, baseY + 0.9, -3.4]}>
          <sphereGeometry args={[0.56, 28, 28]} />
          <meshPhysicalMaterial
            color="#b8c7f5"
            metalness={0.75}
            roughness={0.08}
            iridescence={1}
          />
        </mesh>
      </group>
    </group>
  );
}

export function Environment({
  introPhase,
  scrollProgress,
  ambientCount,
  celebrationActive,
  hearts,
  selectedHeartId,
  onSelectHeart,
  reducedMotion,
}: EnvironmentProps) {
  const { scene } = useThree();
  const starPointsRef = useRef<THREE.Points | null>(null);
  const starMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const shootingStarMeshRef = useRef<THREE.Mesh | null>(null);
  const shootingStarMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const constellationLineRef = useRef<THREE.LineSegments | null>(null);
  const constellationLineMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const constellationStarRef = useRef<THREE.Points | null>(null);
  const constellationStarMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const nebulaMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const nebulaMatRefs = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const celebrationLightRef = useRef<THREE.PointLight | null>(null);
  const bgColorRef = useRef(new THREE.Color('#030206'));
  const targetBgRef = useRef(new THREE.Color('#030206'));
  const starFadeRef = useRef(0);

  const nebulaSpecs = useMemo(
    () => [
      { pos: [0, 0.5, -10.5] as [number, number, number], scale: [24, 14, 1] as [number, number, number], seed: 1.7, opacity: 0.24 },
      { pos: [0, -18, -7.5] as [number, number, number], scale: [22, 13, 1] as [number, number, number], seed: 4.9, opacity: 0.32 },
      { pos: [0, -36, -9.5] as [number, number, number], scale: [24, 14, 1] as [number, number, number], seed: 8.3, opacity: 0.27 },
      { pos: [0, -61, -9.0] as [number, number, number], scale: [26, 18, 1] as [number, number, number], seed: 12.1, opacity: 0.28 },
    ],
    [],
  );

  const {
    starGeo,
    starUniforms,
    shootingGeo,
    shootingUniforms,
    constellationLineGeo,
    constellationStarGeo,
    constellationLineUniforms,
    constellationStarUniforms,
    nebulaUniformSets,
  } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(ambientCount * 3);
    const phases = new Float32Array(ambientCount);
    const sizes = new Float32Array(ambientCount);
    const glints = new Float32Array(ambientCount);
    const colors = new Float32Array(ambientCount * 3);

    const palette = [
      new THREE.Color('#f6dce8'), // blush pink
      new THREE.Color('#c9b9f1'), // lavender
      new THREE.Color('#b8c7f5'), // periwinkle
      new THREE.Color('#e9d2a5'), // champagne gold
      new THREE.Color('#f7d7c4'), // soft peach
    ];

    for (let i = 0; i < ambientCount; i += 1) {
      const i3 = i * 3;
      positions[i3] = (seededRandom(i * 5 + 1) - 0.5) * 26;
      positions[i3 + 1] = 10 - seededRandom(i * 5 + 2) * 105;
      positions[i3 + 2] = -12 + seededRandom(i * 5 + 3) * 14;
      phases[i] = seededRandom(i * 5 + 4) * Math.PI * 2;

      const tierRoll = seededRandom(i * 7 + 9);
      const isHero = tierRoll > 0.88;
      sizes[i] = isHero
        ? 2.1 + seededRandom(i * 7 + 10) * 0.85
        : tierRoll > 0.65
          ? 1.2 + seededRandom(i * 7 + 10) * 0.55
          : 0.65 + seededRandom(i * 7 + 10) * 0.4;
      glints[i] = isHero ? 1.0 : 0.0;

      const c = isHero && i % 2 === 0 ? palette[3]! : palette[i % palette.length] ?? palette[0];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aGlint', new THREE.BufferAttribute(glints, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    // 4 staggered GPU shooting stars across realms
    const meteors = [
      { origin: [-7.5, 4.2, -8.5], dir: [0.89, -0.45, 0.04], cycle: 10.6, offset: 1.5, length: 2.9, width: 0.068, color: '#fff9f5' },
      { origin: [7.8, -12.6, -9.0], dir: [-0.88, -0.47, 0.03], cycle: 12.8, offset: 5.2, length: 3.3, width: 0.072, color: '#e9d2a5' },
      { origin: [-7.2, -31.2, -9.2], dir: [0.91, -0.41, 0.02], cycle: 11.4, offset: 8.6, length: 3.0, width: 0.065, color: '#f6dce8' },
      { origin: [7.6, -49.5, -9.4], dir: [-0.86, -0.5, 0.03], cycle: 13.9, offset: 3.1, length: 3.4, width: 0.072, color: '#c9b9f1' },
    ] as const;

    const mCount = meteors.length;
    const mPos = new Float32Array(mCount * 4 * 3);
    const mUv = new Float32Array(mCount * 4 * 2);
    const mOrigin = new Float32Array(mCount * 4 * 3);
    const mDir = new Float32Array(mCount * 4 * 3);
    const mCycle = new Float32Array(mCount * 4);
    const mOffset = new Float32Array(mCount * 4);
    const mLength = new Float32Array(mCount * 4);
    const mWidth = new Float32Array(mCount * 4);
    const mColor = new Float32Array(mCount * 4 * 3);
    const mIdx: number[] = [];

    const corners: ReadonlyArray<[number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    meteors.forEach((m, mi) => {
      const col = new THREE.Color(m.color);
      const dirVec = new THREE.Vector3(m.dir[0], m.dir[1], m.dir[2]).normalize();
      for (let v = 0; v < 4; v += 1) {
        const vi = mi * 4 + v;
        const [u, w] = corners[v]!;
        mPos[vi * 3] = m.origin[0];
        mPos[vi * 3 + 1] = m.origin[1];
        mPos[vi * 3 + 2] = m.origin[2];
        mUv[vi * 2] = u;
        mUv[vi * 2 + 1] = w;
        mOrigin[vi * 3] = m.origin[0];
        mOrigin[vi * 3 + 1] = m.origin[1];
        mOrigin[vi * 3 + 2] = m.origin[2];
        mDir[vi * 3] = dirVec.x;
        mDir[vi * 3 + 1] = dirVec.y;
        mDir[vi * 3 + 2] = dirVec.z;
        mCycle[vi] = m.cycle;
        mOffset[vi] = m.offset;
        mLength[vi] = m.length;
        mWidth[vi] = m.width;
        mColor[vi * 3] = col.r;
        mColor[vi * 3 + 1] = col.g;
        mColor[vi * 3 + 2] = col.b;
      }
      const b = mi * 4;
      mIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    sGeo.setAttribute('aUv', new THREE.BufferAttribute(mUv, 2));
    sGeo.setAttribute('aOrigin', new THREE.BufferAttribute(mOrigin, 3));
    sGeo.setAttribute('aDir', new THREE.BufferAttribute(mDir, 3));
    sGeo.setAttribute('aCycle', new THREE.BufferAttribute(mCycle, 1));
    sGeo.setAttribute('aOffset', new THREE.BufferAttribute(mOffset, 1));
    sGeo.setAttribute('aLength', new THREE.BufferAttribute(mLength, 1));
    sGeo.setAttribute('aWidth', new THREE.BufferAttribute(mWidth, 1));
    sGeo.setAttribute('aColor', new THREE.BufferAttribute(mColor, 3));
    sGeo.setIndex(mIdx);

    // 3 curated poetic constellations across the sky
    const constellationDefs: ReadonlyArray<{
      phaseOffset: number;
      color: string;
      nodes: ReadonlyArray<[number, number, number]>;
      edges: ReadonlyArray<[number, number]>;
    }> = [
      {
        // Lotus Crown above Dream Gallery
        phaseOffset: 0.4,
        color: '#e9d2a5',
        nodes: [
          [-4.2, -15.3, -6.3],
          [-2.9, -14.3, -6.4],
          [-1.5, -14.9, -6.2],
          [0.0, -14.0, -6.3],
          [1.6, -14.8, -6.2],
          [3.1, -14.2, -6.4],
          [4.3, -15.2, -6.3],
        ],
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
          [5, 6],
          [1, 3],
          [3, 5],
        ],
      },
      {
        // Celestial Butterfly above Blooming Sky
        phaseOffset: 2.3,
        color: '#f6dce8',
        nodes: [
          [0.0, -32.2, -6.6],
          [0.0, -33.2, -6.6],
          [-2.4, -31.8, -6.7],
          [-3.2, -33.1, -6.7],
          [-1.6, -33.9, -6.6],
          [2.4, -31.8, -6.7],
          [3.2, -33.1, -6.7],
          [1.6, -33.9, -6.6],
        ],
        edges: [
          [0, 1],
          [0, 2],
          [2, 3],
          [3, 4],
          [4, 1],
          [0, 5],
          [5, 6],
          [6, 7],
          [7, 1],
        ],
      },
      {
        // Moonlit Ribbon above Cake & Keepsakes
        phaseOffset: 4.1,
        color: '#c9b9f1',
        nodes: [
          [-4.4, -50.3, -6.8],
          [-2.7, -51.2, -6.9],
          [-1.1, -50.4, -6.7],
          [0.4, -51.3, -6.8],
          [2.2, -50.5, -6.8],
          [4.0, -51.4, -6.9],
          [0.4, -49.6, -6.7],
        ],
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
          [2, 6],
          [6, 4],
        ],
      },
    ];

    const linePositions: number[] = [];
    const lineOrders: number[] = [];
    const linePhases: number[] = [];
    const cStarPositions: number[] = [];
    const cStarPhases: number[] = [];
    const cStarColors: number[] = [];

    constellationDefs.forEach((def, cIdx) => {
      const col = new THREE.Color(def.color);
      def.nodes.forEach((n, nIdx) => {
        cStarPositions.push(n[0], n[1], n[2]);
        cStarPhases.push(def.phaseOffset + nIdx * 0.7);
        cStarColors.push(col.r, col.g, col.b);
      });
      def.edges.forEach(([aIdx, bIdx], eIdx) => {
        const a = def.nodes[aIdx]!;
        const b = def.nodes[bIdx]!;
        linePositions.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        const fracA = eIdx / Math.max(1, def.edges.length);
        const fracB = (eIdx + 1) / Math.max(1, def.edges.length);
        lineOrders.push(fracA, fracB);
        linePhases.push(def.phaseOffset + cIdx * 0.8, def.phaseOffset + cIdx * 0.8);
      });
    });

    const clGeo = new THREE.BufferGeometry();
    clGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    clGeo.setAttribute('aOrder', new THREE.Float32BufferAttribute(lineOrders, 1));
    clGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(linePhases, 1));

    const csGeo = new THREE.BufferGeometry();
    csGeo.setAttribute('position', new THREE.Float32BufferAttribute(cStarPositions, 3));
    csGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(cStarPhases, 1));
    csGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(cStarColors, 3));

    const motionVal = reducedMotion ? 0 : 1;

    return {
      starGeo: geo,
      starUniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uMotion: { value: motionVal } },
      shootingGeo: sGeo,
      shootingUniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uMotion: { value: motionVal } },
      constellationLineGeo: clGeo,
      constellationStarGeo: csGeo,
      constellationLineUniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uMotion: { value: motionVal } },
      constellationStarUniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uMotion: { value: motionVal } },
      nebulaUniformSets: nebulaSpecs.map((spec) => ({
        uTime: { value: 0 },
        uFade: { value: 0 },
        uSeed: { value: spec.seed },
        uMotion: { value: motionVal },
        uOpacity: { value: spec.opacity },
      })),
    };
  }, [ambientCount, nebulaSpecs, reducedMotion]);

  useLayoutEffect(() => {
    if (starPointsRef.current) starPointsRef.current.visible = false;
    if (shootingStarMeshRef.current) shootingStarMeshRef.current.visible = false;
    if (constellationLineRef.current) constellationLineRef.current.visible = false;
    if (constellationStarRef.current) constellationStarRef.current.visible = false;
    nebulaMeshRefs.current.forEach((m) => {
      if (m) m.visible = false;
    });
  }, []);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      shootingGeo.dispose();
      constellationLineGeo.dispose();
      constellationStarGeo.dispose();
    };
  }, [constellationLineGeo, constellationStarGeo, shootingGeo, starGeo]);

  const skyPalette = useMemo(
    () => ({
      voidBlack: new THREE.Color('#030206'),
      bloomGlow: new THREE.Color('#140b1f'),
      twilightViolet: new THREE.Color('#29213f'),
      dreamLavender: new THREE.Color('#3f3161'),
      blushDusk: new THREE.Color('#4f3758'),
    }),
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const targetStarFade =
      introPhase === 'palace' || introPhase === 'dissolve' || introPhase === 'done' ? 1 : 0;
    starFadeRef.current += (targetStarFade - starFadeRef.current) * Math.min(1, dt * 1.45);
    const fadeVal = starFadeRef.current;
    const isSkyShown = fadeVal > 0.004;
    if (starPointsRef.current) starPointsRef.current.visible = isSkyShown;
    if (shootingStarMeshRef.current) shootingStarMeshRef.current.visible = isSkyShown;
    if (constellationLineRef.current) constellationLineRef.current.visible = isSkyShown;
    if (constellationStarRef.current) constellationStarRef.current.visible = isSkyShown;

    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value = t;
      starMatRef.current.uniforms.uFade.value = fadeVal;
    }
    if (shootingStarMatRef.current) {
      shootingStarMatRef.current.uniforms.uTime.value = t;
      shootingStarMatRef.current.uniforms.uFade.value = fadeVal;
    }
    if (constellationLineMatRef.current) {
      constellationLineMatRef.current.uniforms.uTime.value = t;
      constellationLineMatRef.current.uniforms.uFade.value = fadeVal;
    }
    if (constellationStarMatRef.current) {
      constellationStarMatRef.current.uniforms.uTime.value = t;
      constellationStarMatRef.current.uniforms.uFade.value = fadeVal;
    }
    for (let i = 0; i < nebulaMeshRefs.current.length; i += 1) {
      const nMesh = nebulaMeshRefs.current[i];
      if (nMesh) nMesh.visible = isSkyShown;
      const nMat = nebulaMatRefs.current[i];
      if (nMat) {
        nMat.uniforms.uTime.value = t;
        nMat.uniforms.uFade.value = fadeVal;
      }
    }

    if (introPhase === 'darkness' || introPhase === 'materialize') {
      targetBgRef.current.copy(skyPalette.voidBlack);
    } else if (introPhase === 'bloom') {
      targetBgRef.current.copy(skyPalette.bloomGlow);
    } else if (introPhase === 'palace') {
      targetBgRef.current.copy(skyPalette.twilightViolet);
    } else if (scrollProgress < 0.5) {
      targetBgRef.current.lerpColors(
        skyPalette.twilightViolet,
        skyPalette.dreamLavender,
        scrollProgress * 2,
      );
    } else {
      targetBgRef.current.lerpColors(
        skyPalette.dreamLavender,
        skyPalette.blushDusk,
        (scrollProgress - 0.5) * 2,
      );
    }

    bgColorRef.current.lerp(targetBgRef.current, Math.min(1, dt * 2.2));

    // eslint-disable-next-line react-hooks/immutability
    scene.background = bgColorRef.current;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(bgColorRef.current);
    }

    if (celebrationLightRef.current) {
      const target = celebrationActive ? 4.2 : 0.8;
      celebrationLightRef.current.intensity +=
        (target - celebrationLightRef.current.intensity) * Math.min(1, dt * 3);
    }
  });

  const isIntroDark =
    introPhase === 'darkness' || introPhase === 'materialize' || introPhase === 'bloom';

  return (
    <>
      <fogExp2 attach="fog" args={['#030206', 0.036]} />

      <ambientLight intensity={isIntroDark ? 0.14 : 0.85} color="#f6dce8" />
      <directionalLight position={[6, 10, 8]} intensity={isIntroDark ? 0.35 : 1.45} color="#fff9f5" />
      <pointLight position={[-6, 2, 4]} intensity={isIntroDark ? 0.2 : 2.2} color="#f3c6d8" distance={28} />
      <pointLight position={[5, -18, 4]} intensity={2.2} color="#c9b9f1" distance={28} />
      <pointLight position={[-5, -36, 4]} intensity={2.1} color="#f7d7c4" distance={28} />
      <pointLight
        ref={celebrationLightRef}
        position={[0, -54, 4]}
        intensity={0.8}
        color="#e9d2a5"
        distance={28}
      />

      {/* Ambient Dream Starlight (fades in smoothly starting in revelation phase) */}
      <points ref={starPointsRef} geometry={starGeo}>
        <shaderMaterial
          ref={starMatRef}
          vertexShader={STAR_VERT}
          fragmentShader={STAR_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={starUniforms}
        />
      </points>

      {/* Staggered GPU Shooting Stars */}
      <mesh ref={shootingStarMeshRef} geometry={shootingGeo} frustumCulled={false}>
        <shaderMaterial
          ref={shootingStarMatRef}
          vertexShader={SHOOTING_STAR_VERT}
          fragmentShader={SHOOTING_STAR_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={shootingUniforms}
        />
      </mesh>

      {/* Poetic Animated Constellations across the Sky */}
      <lineSegments ref={constellationLineRef} geometry={constellationLineGeo}>
        <shaderMaterial
          ref={constellationLineMatRef}
          vertexShader={CONSTELLATION_LINE_VERT}
          fragmentShader={CONSTELLATION_LINE_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={constellationLineUniforms}
        />
      </lineSegments>
      <points ref={constellationStarRef} geometry={constellationStarGeo}>
        <shaderMaterial
          ref={constellationStarMatRef}
          vertexShader={CONSTELLATION_STAR_VERT}
          fragmentShader={CONSTELLATION_STAR_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={constellationStarUniforms}
        />
      </points>

      {/* Soft Blush-Pink, Lavender & Champagne-Gold Nebula Layers */}
      {nebulaSpecs.map((spec, idx) => (
        <mesh
          key={`nebula-${idx}`}
          ref={(el) => {
            nebulaMeshRefs.current[idx] = el;
          }}
          position={spec.pos}
          scale={spec.scale}
        >
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            ref={(el) => {
              nebulaMatRefs.current[idx] = el;
            }}
            vertexShader={NEBULA_VERT}
            fragmentShader={NEBULA_FRAG}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={nebulaUniformSets[idx]}
          />
        </mesh>
      ))}

      {/* Cursor Magic Ribbon Trail */}
      <CursorRibbon enabled={!reducedMotion} />

      {/* World A: Floating Cloud Kingdom (y = 0) */}
      <CloudKingdom
        baseY={0}
        visible={introPhase === 'dissolve' || introPhase === 'done'}
        reducedMotion={reducedMotion}
      />

      {/* World C: Celestial Dreamscape around Memory Universe (y = -18) */}
      <CelestialDreamscape
        baseY={-18}
        hearts={hearts}
        selectedHeartId={selectedHeartId}
        onSelectHeart={onSelectHeart}
      />

      {/* World D: Surreal Luxury Ribbons & Chrome Sculptures (y = -54 & y = -72) */}
      <SurrealLuxurySculptures baseY={-54} />
      <SurrealLuxurySculptures baseY={-72} />
    </>
  );
}
