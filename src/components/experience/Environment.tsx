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
attribute vec3 aColor;
uniform float uTime;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vColor = aColor;
  vec3 p = position;
  p.x += sin(uTime * 0.42 + aPhase) * 0.35;
  p.y += cos(uTime * 0.36 + aPhase * 1.2) * 0.3;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(24.0 / max(1.0, -mv.z), 1.5, 9.5);
  vAlpha = 0.45 + 0.55 * sin(uTime * 1.9 + aPhase * 3.0);
}
`;

const STAR_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  if (d > 0.5) discard;
  float glow = smoothstep(0.5, 0.04, d);
  gl_FragColor = vec4(vColor, vAlpha * glow * uFade);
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

void main() {
  vec2 centered = vUv - 0.5;
  float r = length(centered);
  float n = noise(vUv * 4.2 + vec2(uTime * 0.035, -uTime * 0.025)) * 0.65
          + noise(vUv * 8.5 - uTime * 0.04) * 0.35;
  float mask = smoothstep(0.5, 0.08, r) * n;

  vec3 blush = vec3(0.96, 0.86, 0.91);
  vec3 lavender = vec3(0.79, 0.73, 0.95);
  vec3 periwinkle = vec3(0.72, 0.78, 0.96);
  vec3 col = mix(blush, mix(lavender, periwinkle, vUv.x), n);

  gl_FragColor = vec4(col, mask * 0.34);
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
    m.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, delta * 5));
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

/** World C: Celestial Planets, Moons, Crystal Rings & Particle Constellations */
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
  const constellationMatRef = useRef<THREE.LineBasicMaterial | null>(null);

  const constellationGeo = useMemo(() => {
    const pts = [
      new THREE.Vector3(-4.5, baseY + 2.1, -5.0),
      new THREE.Vector3(-3.1, baseY + 2.6, -5.2),
      new THREE.Vector3(-1.8, baseY + 1.8, -4.9),
      new THREE.Vector3(-0.3, baseY + 2.4, -5.1),
      new THREE.Vector3(1.5, baseY + 2.7, -5.2),
      new THREE.Vector3(3.2, baseY + 2.0, -4.8),
      new THREE.Vector3(4.6, baseY + 2.5, -5.1),
    ];
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [baseY]);

  useEffect(() => {
    return () => constellationGeo.dispose();
  }, [constellationGeo]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (planetRef.current) {
      planetRef.current.rotation.y += delta * 0.11;
      planetRef.current.position.y = baseY + 1.4 + Math.sin(t * 0.45) * 0.18;
    }
    if (constellationMatRef.current) {
      // Constellations softly appear and dissolve again
      constellationMatRef.current.opacity = Math.max(
        0.04,
        0.35 + Math.sin(t * 0.55) * 0.3,
      );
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

      {/* Particle constellation lines that gently glow and fade */}
      <lineSegments geometry={constellationGeo}>
        <lineBasicMaterial
          ref={constellationMatRef}
          color="#e9d2a5"
          transparent
          opacity={0.35}
        />
      </lineSegments>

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
  const nebulaARef = useRef<THREE.Mesh | null>(null);
  const nebulaBRef = useRef<THREE.Mesh | null>(null);
  const celebrationLightRef = useRef<THREE.PointLight | null>(null);
  const bgColorRef = useRef(new THREE.Color('#030206'));
  const targetBgRef = useRef(new THREE.Color('#030206'));
  const starFadeRef = useRef(0);

  const { starGeo, starUniforms, nebulaUniformsA, nebulaUniformsB } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(ambientCount * 3);
    const phases = new Float32Array(ambientCount);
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

      const c = palette[i % palette.length] ?? palette[0];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    return {
      starGeo: geo,
      starUniforms: { uTime: { value: 0 }, uFade: { value: 0 } },
      nebulaUniformsA: { uTime: { value: 0 } },
      nebulaUniformsB: { uTime: { value: 0 } },
    };
  }, [ambientCount]);

  useLayoutEffect(() => {
    if (starPointsRef.current) {
      starPointsRef.current.visible = false;
    }
  }, []);

  useEffect(() => {
    return () => starGeo.dispose();
  }, [starGeo]);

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
    if (starPointsRef.current) {
      starPointsRef.current.visible = starFadeRef.current > 0.004;
    }

    if (starMatRef.current) {
      starMatRef.current.uniforms.uTime.value = t;
      starMatRef.current.uniforms.uFade.value = starFadeRef.current;
    }
    const nMatA = nebulaARef.current?.material;
    if (nMatA instanceof THREE.ShaderMaterial) nMatA.uniforms.uTime.value = t;
    const nMatB = nebulaBRef.current?.material;
    if (nMatB instanceof THREE.ShaderMaterial) nMatB.uniforms.uTime.value = t;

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

      {/* Cursor Magic Ribbon Trail */}
      <CursorRibbon enabled={!reducedMotion} />

      {/* World A: Floating Cloud Kingdom (y = 0) */}
      <CloudKingdom
        baseY={0}
        visible={introPhase === 'dissolve' || introPhase === 'done'}
      />

      {/* World C: Celestial Dreamscape around Memory Universe (y = -18) */}
      <mesh ref={nebulaARef} position={[0, -18, -7.5]} scale={[22, 13, 1]}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          vertexShader={NEBULA_VERT}
          fragmentShader={NEBULA_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={nebulaUniformsA}
        />
      </mesh>
      <CelestialDreamscape
        baseY={-18}
        hearts={hearts}
        selectedHeartId={selectedHeartId}
        onSelectHeart={onSelectHeart}
      />

      {/* World D: Surreal Luxury Ribbons & Chrome Sculptures (y = -54 & y = -72) */}
      <mesh ref={nebulaBRef} position={[0, -54, -8]} scale={[22, 13, 1]}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          vertexShader={NEBULA_VERT}
          fragmentShader={NEBULA_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={nebulaUniformsB}
        />
      </mesh>
      <SurrealLuxurySculptures baseY={-54} />
      <SurrealLuxurySculptures baseY={-72} />
    </>
  );
}
