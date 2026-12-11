import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSparkleTexture, seededRandom } from '../../utils/deviceTier';
import type { IntroPhase } from './IntroSequence';

interface HibiscusBloomProps {
  phase: IntroPhase;
  reducedMotion: boolean;
}

const PETAL_VERT = /* glsl */ `
uniform float uTime;
uniform float uCurl;
uniform float uOrganicSeed;
varying vec2 vUv;
varying vec3 vNormalDir;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vec3 pos = position;

  // uv.y = 0 at petal base (attached to stamen), 1 at ruffled outer margin
  // uv.x = 0..1 across width (0.5 is central vein)
  float across = (uv.x - 0.5) * 2.0; // -1..1
  float along = uv.y;                //  0..1

  // Hibiscus obovate silhouette: narrow claw at base, lush broad rounded fan outward
  float widthProfile = pow(sin(along * 2.55), 0.72) * 1.18 + along * 0.18;
  // Soft rounded notch/scallop at outer edge
  float tipCurve = 1.0 - pow(across, 2.0) * 0.24 * smoothstep(0.55, 1.0, along);
  pos.x *= widthProfile;
  pos.y *= tipCurve;

  // Delicate organic margin ruffles (stronger near outer edge)
  float ruffle = sin(across * 9.5 + uOrganicSeed * 6.283 + uTime * 0.55)
               * 0.055 * smoothstep(0.45, 1.0, along) * (1.0 - uCurl * 0.6);
  // Natural longitudinal cupping + inward bud curl when uCurl -> 1
  float cup = -pow(across, 2.0) * (0.12 + uCurl * 0.26) * sin(along * 3.14159);
  float tipFold = sin(along * 3.14159) * (0.1 - uCurl * 0.52);

  pos.z += cup + tipFold + ruffle;

  // Gentle breath wave along petal
  pos.z += sin(uTime * 0.9 + uOrganicSeed * 4.0 + along * 2.5) * 0.018 * along;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  vViewPos = -mvPosition.xyz;
  vNormalDir = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const PETAL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uDissolve;
uniform float uOrganicSeed;

varying vec2 vUv;
varying vec3 vNormalDir;
varying vec3 vViewPos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
  float across = (vUv.x - 0.5) * 2.0;
  float along = vUv.y;

  // Softly trim corners so petal blade reads organically rounded inside plane bounds
  float edgeDist = length(vec2(across * 0.94, (along - 0.46) * 1.14));
  float silhouette = 1.0 - smoothstep(0.49, 0.56, edgeDist);
  if (silhouette < 0.02) discard;

  // Rich hibiscus gradient: deep rose throat -> velvety rose -> silky pink -> soft blush rim
  vec3 deepThroat = vec3(0.45, 0.06, 0.22);
  vec3 hibiscusRose = vec3(0.84, 0.22, 0.46);
  vec3 silkyPink = vec3(0.92, 0.48, 0.68);
  vec3 paleBlush = vec3(0.95, 0.72, 0.84);

  vec3 baseCol = mix(deepThroat, hibiscusRose, smoothstep(0.03, 0.34, along));
  baseCol = mix(baseCol, silkyPink, smoothstep(0.30, 0.72, along));
  baseCol = mix(baseCol, paleBlush, smoothstep(0.68, 0.98, along));

  // Delicate luminous radiating veins curving outward from throat
  float fanCoord = across / (0.28 + along * 0.95);
  float primaryVeins = pow(max(0.0, cos(fanCoord * 16.0 + sin(along * 4.0 + uOrganicSeed) * 0.6)), 10.0);
  float fineVeins = pow(max(0.0, cos(fanCoord * 34.0)), 14.0) * 0.45;
  float veinMask = (primaryVeins + fineVeins) * smoothstep(0.06, 0.28, along) * (1.0 - smoothstep(0.82, 1.0, along));

  vec3 veinGlow = mix(vec3(0.98, 0.44, 0.66), vec3(0.99, 0.78, 0.88), along);
  vec3 color = mix(baseCol, veinGlow, veinMask * 0.56);

  // Silky subsurface translucency & pearlescent Fresnel rim glow (kept below bloom blow-out)
  vec3 viewDir = normalize(vViewPos);
  float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), viewDir)), 2.3);
  float throatGlow = exp(-along * 4.2) * 0.22;

  color += vec3(0.98, 0.64, 0.80) * fresnel * 0.26;
  color += vec3(0.96, 0.34, 0.58) * throatGlow;

  // Fine starry edge-inward particle dissolve during Phase 5
  float n = noise(vUv * 24.0 + uOrganicSeed * 9.0) * 0.65
          + noise(vUv * 46.0 - uOrganicSeed * 4.0) * 0.35;
  float dissolveThreshold = (1.0 - along * 0.52) * 0.42 + n * 0.58;
  float dissolveMask = smoothstep(uDissolve - 0.11, uDissolve + 0.03, dissolveThreshold);
  float dissolveRim = smoothstep(uDissolve - 0.13, uDissolve - 0.01, dissolveThreshold) * (1.0 - dissolveMask);

  color += vec3(0.99, 0.66, 0.84) * dissolveRim * 0.95;

  float alpha = silhouette * uOpacity * dissolveMask * mix(0.8, 0.94, 1.0 - along * 0.35);
  if (alpha < 0.015) discard;

  gl_FragColor = vec4(color, alpha);
}
`;

const DISSOLVE_PARTICLE_VERT = /* glsl */ `
attribute vec3 aSeed;
attribute vec3 aColor;

uniform float uTime;
uniform float uBloom;
uniform float uDissolve;
uniform float uAmbientAlpha;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vColor = aColor;

  // Start inside the blooming flower petals, then scatter outward as pink stardust
  vec3 pos = position * (0.45 + 0.55 * uBloom);

  float swirlAngle = aSeed.x * 6.2831853 + uDissolve * (2.6 + aSeed.y * 2.2) + uTime * 0.35;
  vec3 scatter = vec3(
    cos(swirlAngle) * (0.9 + aSeed.y * 3.4),
    sin(swirlAngle) * (0.9 + aSeed.y * 3.0) + uDissolve * (0.6 + aSeed.z * 1.4),
    (aSeed.z - 0.35) * 3.2
  );

  // Subtle ambient drift even before dissolve
  vec3 gentleDrift = vec3(
    sin(uTime * 0.7 + aSeed.x * 12.0) * 0.09,
    cos(uTime * 0.6 + aSeed.y * 10.0) * 0.09 + (aSeed.z * 0.25),
    sin(uTime * 0.5 + aSeed.z * 8.0) * 0.08
  );

  vec3 finalPos = pos + gentleDrift + scatter * pow(uDissolve, 0.82);

  vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float burst = sin(clamp(uDissolve, 0.0, 1.0) * 3.14159265);
  float ptSize = mix(2.0, 5.2, burst) * (0.65 + aSeed.y * 0.7);
  gl_PointSize = clamp(ptSize * (9.5 / max(1.0, -mvPosition.z)), 1.5, 18.0);

  float fadeOut = 1.0 - smoothstep(0.72, 1.0, uDissolve);
  vAlpha = (uAmbientAlpha + burst * 0.88) * fadeOut;
}
`;

const DISSOLVE_PARTICLE_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r = length(c);
  if (r > 0.5) discard;
  float glow = smoothstep(0.5, 0.04, r);
  gl_FragColor = vec4(vColor, vAlpha * glow);
}
`;

const PETAL_SPECS = [
  { angle: 0.0, tiltOffset: 0.02, scale: 1.02, delay: 0.0, seed: 0.17 },
  { angle: (Math.PI * 2) / 5, tiltOffset: -0.04, scale: 0.98, delay: 0.12, seed: 0.39 },
  { angle: (Math.PI * 4) / 5, tiltOffset: 0.05, scale: 1.04, delay: 0.24, seed: 0.61 },
  { angle: (Math.PI * 6) / 5, tiltOffset: -0.02, scale: 0.99, delay: 0.16, seed: 0.78 },
  { angle: (Math.PI * 8) / 5, tiltOffset: 0.03, scale: 1.01, delay: 0.08, seed: 0.93 },
] as const;

export function HibiscusBloom({ phase, reducedMotion }: HibiscusBloomProps) {
  const flowerGroupRef = useRef<THREE.Group | null>(null);
  const coreLightRef = useRef<THREE.PointLight | null>(null);
  const orbRef = useRef<THREE.Mesh | null>(null);
  const hingeRefs = useRef<Array<THREE.Group | null>>([]);
  const petalMatRefs = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const stamenGroupRef = useRef<THREE.Group | null>(null);
  const dissolvePointsRef = useRef<THREE.Points | null>(null);
  const trailPointsRef = useRef<THREE.Points | null>(null);

  // Smooth internal animation progress values
  const animStateRef = useRef({
    lightAppear: 0,
    flowerAppear: 0,
    bloomProgress: reducedMotion ? 1 : 0,
    dissolveProgress: 0,
  });

  // High-resolution petal mesh translated so its base sits at local origin (hinge pivot)
  const petalGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1.75, 2.25, 32, 42);
    geo.translate(0, 1.125, 0);
    return geo;
  }, []);

  const petalUniformSets = useMemo(
    () =>
      PETAL_SPECS.map((spec) => ({
        uTime: { value: 0 },
        uCurl: { value: reducedMotion ? 0 : 1 },
        uOpacity: { value: 0 },
        uDissolve: { value: 0 },
        uOrganicSeed: { value: spec.seed },
      })),
    [reducedMotion],
  );

  // Curved hibiscus staminal column + pollen anthers (-Z in local space becomes +Y upward after +90deg X rotation)
  const { styleGeo, anthers, stigmas } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.03, 0.45, -0.07),
      new THREE.Vector3(0.05, 0.95, -0.17),
      new THREE.Vector3(0.02, 1.38, -0.28),
    ]);
    const tube = new THREE.TubeGeometry(curve, 24, 0.042, 12, false);

    const antherList: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [];
    for (let i = 0; i < 24; i += 1) {
      const t = 0.42 + (i / 24) * 0.44;
      const pt = curve.getPoint(t);
      const a = i * 2.39996; // Golden angle distribution along upper style
      const r = 0.095 + seededRandom(i + 50) * 0.055;
      antherList.push({
        pos: [pt.x + Math.cos(a) * r, pt.y + 0.02, pt.z + Math.sin(a) * r],
        rot: [Math.sin(a) * 0.5, a, Math.cos(a) * 0.5],
      });
    }

    const tip = curve.getPoint(1);
    const stigmaList = Array.from({ length: 5 }, (_, idx) => {
      const a = (idx / 5) * Math.PI * 2;
      return [
        tip.x + Math.cos(a) * 0.095,
        tip.y + 0.06,
        tip.z + Math.sin(a) * 0.095,
      ] as [number, number, number];
    });

    return { styleGeo: tube, anthers: antherList, stigmas: stigmaList };
  }, []);

  // GPU particle cloud sampled across the 5 petals for Phase 5 dissolve + subtle ambient glow
  const { dissolveGeo, dissolveUniforms, trailGeo } = useMemo(() => {
    const count = 4200;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const throatCol = new THREE.Color('#b32455');
    const roseCol = new THREE.Color('#f06498');
    const blushCol = new THREE.Color('#ffd6e8');
    const goldCol = new THREE.Color('#f7d7c4');
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const petalIdx = i % 5;
      const spec = PETAL_SPECS[petalIdx]!;
      const u = seededRandom(i * 6 + 1);
      const v = Math.pow(seededRandom(i * 6 + 2), 0.72); // denser toward silky outer body

      const across = (u - 0.5) * 2;
      const widthProf = Math.pow(Math.sin(v * 2.55), 0.72) * 1.18 + v * 0.18;
      const localX = across * 0.76 * widthProf;
      const localY = v * 1.98;

      // Rotate into the 5-petal blossom plane (facing viewer)
      const angle = spec.angle;
      positions[i3] = localX * Math.cos(angle) - localY * Math.sin(angle);
      positions[i3 + 1] = localX * Math.sin(angle) + localY * Math.cos(angle);
      positions[i3 + 2] = 0.1 + seededRandom(i * 6 + 3) * 0.25;

      seeds[i3] = seededRandom(i * 6 + 4);
      seeds[i3 + 1] = seededRandom(i * 6 + 5);
      seeds[i3 + 2] = seededRandom(i * 6 + 6);

      if (v < 0.24) {
        tmp.lerpColors(throatCol, roseCol, v / 0.24);
      } else if (v < 0.75) {
        tmp.lerpColors(roseCol, blushCol, (v - 0.24) / 0.51);
      } else {
        tmp.lerpColors(blushCol, goldCol, (v - 0.75) / 0.25);
      }
      colors[i3] = tmp.r;
      colors[i3 + 1] = tmp.g;
      colors[i3 + 2] = tmp.b;
    }

    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    dGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    dGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    // Delicate ambient pink light motes around the blooming flower
    const trailCount = 120;
    const tPos = new Float32Array(trailCount * 3);
    for (let i = 0; i < trailCount; i += 1) {
      const a = seededRandom(i * 3 + 91) * Math.PI * 2;
      const r = 0.4 + seededRandom(i * 3 + 92) * 3.2;
      tPos[i * 3] = Math.cos(a) * r;
      tPos[i * 3 + 1] = Math.sin(a) * r * 0.85;
      tPos[i * 3 + 2] = (seededRandom(i * 3 + 93) - 0.5) * 1.6;
    }
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));

    return {
      dissolveGeo: dGeo,
      trailGeo: tGeo,
      dissolveUniforms: {
        uTime: { value: 0 },
        uBloom: { value: reducedMotion ? 1 : 0 },
        uDissolve: { value: 0 },
        uAmbientAlpha: { value: 0 },
      },
    };
  }, [reducedMotion]);

  const sparkleMap = useMemo(() => getSparkleTexture(), []);

  const trailMatRef = useRef<THREE.PointsMaterial | null>(null);

  // Initialize animated Three.js state once on mount so React phase re-renders never snap transforms
  useLayoutEffect(() => {
    const startBloom = reducedMotion ? 1 : 0;
    if (orbRef.current) {
      orbRef.current.scale.setScalar(0.001);
    }
    if (coreLightRef.current) {
      coreLightRef.current.intensity = 0;
    }
    if (flowerGroupRef.current) {
      flowerGroupRef.current.position.set(0, -0.08, 0);
      flowerGroupRef.current.rotation.set(-0.1, 0, 0);
    }
    hingeRefs.current.forEach((hinge, idx) => {
      if (!hinge) return;
      const spec = PETAL_SPECS[idx];
      const pitch = 0.22 + startBloom * (0.94 + (spec?.tiltOffset ?? 0));
      hinge.rotation.set(pitch, 0, 0);
    });
    if (stamenGroupRef.current) {
      stamenGroupRef.current.scale.setScalar(reducedMotion ? 1 : 0.001);
    }
    if (trailMatRef.current) {
      trailMatRef.current.opacity = 0.08;
    }
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      petalGeo.dispose();
      styleGeo.dispose();
      dissolveGeo.dispose();
      trailGeo.dispose();
    };
  }, [dissolveGeo, petalGeo, styleGeo, trailGeo]);

  useFrame((state, delta) => {
    if (phase === 'done') return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const st = animStateRef.current;

    // Target values driven smoothly by current intro phase
    const targetLight =
      phase === 'darkness'
        ? 0.45
        : phase === 'palace'
          ? 0.65
          : phase === 'dissolve'
            ? 0.2
            : 0.95;
    const targetAppear =
      phase === 'darkness'
        ? 0.0
        : phase === 'palace'
          ? 0.62
          : phase === 'dissolve'
            ? 0.82
            : 1.0;
    const targetBloom =
      reducedMotion || phase === 'bloom' || phase === 'palace' || phase === 'dissolve'
        ? 1.0
        : phase === 'materialize'
          ? 0.16
          : 0.0;
    const targetDissolve = phase === 'dissolve' ? 1.0 : 0.0;

    st.lightAppear += (targetLight - st.lightAppear) * Math.min(1, dt * 2.2);
    st.flowerAppear += (targetAppear - st.flowerAppear) * Math.min(1, dt * 1.7);
    st.bloomProgress += (targetBloom - st.bloomProgress) * Math.min(1, dt * 1.15);
    st.dissolveProgress += (targetDissolve - st.dissolveProgress) * Math.min(1, dt * 1.35);

    // Subtle light orb glow in Phase 1
    if (orbRef.current) {
      const pulse = 1 + Math.sin(t * 2.6) * 0.12;
      const orbScale =
        phase === 'darkness'
          ? 0.28 * st.lightAppear * pulse
          : Math.max(0.08, 0.28 * (1 - st.bloomProgress * 0.7)) * (1 - st.dissolveProgress);
      orbRef.current.scale.setScalar(Math.max(0.001, orbScale));
    }

    if (coreLightRef.current) {
      coreLightRef.current.intensity =
        (phase === 'darkness' ? 1.4 : 3.2) * st.lightAppear * (1 - st.dissolveProgress * 0.8);
    }

    // Gentle living flower sway; shifts subtly during message reveal to frame text cleanly
    if (flowerGroupRef.current) {
      const targetTiltX = phase === 'palace' ? -0.2 : -0.1;
      const targetY = phase === 'palace' ? 0.08 : -0.08;
      flowerGroupRef.current.position.y +=
        (targetY + Math.sin(t * 0.55) * 0.05 - flowerGroupRef.current.position.y) *
        Math.min(1, dt * 2);
      flowerGroupRef.current.rotation.x +=
        (targetTiltX - flowerGroupRef.current.rotation.x) * Math.min(1, dt * 1.6);
      flowerGroupRef.current.rotation.z = Math.sin(t * 0.35) * 0.05;
    }

    // Staggered organic petal unfolding + shader updates
    PETAL_SPECS.forEach((spec, idx) => {
      const staggered = Math.max(
        0,
        Math.min(1, (st.bloomProgress - spec.delay * 0.45) / (1 - spec.delay * 0.45)),
      );
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - staggered, 3);

      const hinge = hingeRefs.current[idx];
      if (hinge) {
        // From tight bud (0.24 rad) to open silky blossom (1.16 rad)
        const pitch = 0.22 + eased * (0.94 + spec.tiltOffset);
        hinge.rotation.x = pitch;
      }

      const mat = petalMatRefs.current[idx];
      if (mat) {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uCurl.value = 1 - eased;
        mat.uniforms.uOpacity.value = st.flowerAppear;
        mat.uniforms.uDissolve.value = st.dissolveProgress;
      }
    });

    if (stamenGroupRef.current) {
      const s = Math.max(0.001, st.flowerAppear * (1 - st.dissolveProgress * 0.92));
      stamenGroupRef.current.scale.setScalar(s);
      stamenGroupRef.current.rotation.z = Math.sin(t * 0.8) * 0.04;
    }

    // Update GPU dissolve particles
    const dMat = dissolvePointsRef.current?.material;
    if (dMat instanceof THREE.ShaderMaterial) {
      dMat.uniforms.uTime.value = t;
      dMat.uniforms.uBloom.value = st.bloomProgress;
      dMat.uniforms.uDissolve.value = st.dissolveProgress;
      dMat.uniforms.uAmbientAlpha.value =
        phase === 'darkness' ? 0.05 : st.flowerAppear * 0.12;
    }

    // Subtle floating ambient light motes
    if (trailPointsRef.current) {
      trailPointsRef.current.rotation.z += dt * 0.04;
      const tMat = trailMatRef.current;
      if (tMat) {
        tMat.opacity =
          (phase === 'darkness' ? 0.25 : 0.65) * (1 - st.dissolveProgress * 0.6);
      }
    }
  });

  if (phase === 'done') return null;

  return (
    <group position={[0, 0, 1.4]}>
      {/* Central delicate pink light orb */}
      <mesh ref={orbRef} position={[0, 0, 0.2]}>
        <sphereGeometry args={[0.55, 24, 24]} />
        <meshBasicMaterial color="#ffb8d4" transparent opacity={0.9} />
      </mesh>

      <pointLight
        ref={coreLightRef}
        position={[0, 0.2, 1.2]}
        color="#ff9ec4"
        distance={14}
      />

      {/* Main 3D Hibiscus Blossom facing the camera */}
      <group ref={flowerGroupRef}>
        {/* Rotate whole blossom upright toward camera */}
        <group rotation={[Math.PI / 2, 0, 0]}>
          {PETAL_SPECS.map((spec, idx) => (
            <group key={idx} rotation={[0, spec.angle, 0]} scale={spec.scale}>
              <group
                ref={(el) => {
                  hingeRefs.current[idx] = el;
                }}
              >
                <mesh geometry={petalGeo}>
                  <shaderMaterial
                    ref={(el) => {
                      petalMatRefs.current[idx] = el;
                    }}
                    vertexShader={PETAL_VERT}
                    fragmentShader={PETAL_FRAG}
                    transparent
                    depthWrite={false}
                    side={THREE.DoubleSide}
                    uniforms={petalUniformSets[idx]}
                  />
                </mesh>
              </group>
            </group>
          ))}

          {/* Detailed Central Staminal Column, Pollen Anthers & 5 Stigmas */}
          <group ref={stamenGroupRef}>
            <mesh geometry={styleGeo}>
              <meshStandardMaterial
                color="#f7b7d2"
                emissive="#e05a8e"
                emissiveIntensity={0.75}
                roughness={0.28}
              />
            </mesh>

            {anthers.map((a, idx) => (
              <mesh key={`an-${idx}`} position={a.pos} rotation={a.rot}>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial
                  color="#ffe4b8"
                  emissive="#f5b878"
                  emissiveIntensity={0.95}
                  roughness={0.3}
                />
              </mesh>
            ))}

            {stigmas.map((pos, idx) => (
              <mesh key={`st-${idx}`} position={pos}>
                <sphereGeometry args={[0.056, 12, 12]} />
                <meshStandardMaterial
                  color="#ff8ab8"
                  emissive="#ff4788"
                  emissiveIntensity={1.25}
                  roughness={0.25}
                />
              </mesh>
            ))}
          </group>
        </group>
      </group>

      {/* GPU Pink Particle Cloud for Phase 5 Dissolve */}
      <points ref={dissolvePointsRef} geometry={dissolveGeo}>
        <shaderMaterial
          vertexShader={DISSOLVE_PARTICLE_VERT}
          fragmentShader={DISSOLVE_PARTICLE_FRAG}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={dissolveUniforms}
        />
      </points>

      {/* Subtle Floating Pink Light Motes */}
      <points ref={trailPointsRef} geometry={trailGeo}>
        <pointsMaterial
          ref={trailMatRef}
          map={sparkleMap}
          color="#ffb8d6"
          size={0.18}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
