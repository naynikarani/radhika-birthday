import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BlossomNote } from '../../data/messages';
import { getSparkleTexture, seededRandom } from '../../utils/deviceTier';

interface BloomingGardenProps {
  baseY: number;
  blossoms: readonly BlossomNote[];
  selectedBlossomId: string | null;
  onSelectBlossom: (blossom: BlossomNote) => void;
  bloomBoost: boolean;
  approachFactor: number;
}

interface ProceduralFlowerProps {
  blossom: BlossomNote;
  baseY: number;
  isSelected: boolean;
  bloomFactor: number;
  onSelect: (blossom: BlossomNote) => void;
}

function ProceduralFlower({
  blossom,
  baseY,
  isSelected,
  bloomFactor,
  onSelect,
}: ProceduralFlowerProps) {
  const flowerRef = useRef<THREE.Group | null>(null);
  const outerHingeRefs = useRef<Array<THREE.Group | null>>([]);
  const innerHingeRefs = useRef<Array<THREE.Group | null>>([]);
  const [hovered, setHovered] = useState(false);

  const outerAngles = useMemo(
    () => Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2),
    [],
  );
  const innerAngles = useMemo(
    () => Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2 + 0.35),
    [],
  );

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const grp = flowerRef.current;
    if (!grp) return;

    grp.position.y =
      baseY + blossom.position[1] + Math.sin(t * 0.72 + blossom.position[0]) * 0.1;
    // Slight forward tilt toward camera so unfolding petals & golden stamen are clearly visible
    grp.rotation.x = 0.56 + Math.sin(t * 0.45 + blossom.position[0]) * 0.05;
    grp.rotation.y += delta * (hovered || isSelected ? 0.35 : 0.12);

    // Clear bud -> full bloom transition (0.28 rad closed -> 1.15 rad open)
    const openAmount = Math.min(
      1.2,
      Math.max(0.18, bloomFactor + (isSelected ? 0.38 : hovered ? 0.22 : 0)),
    );
    const targetOuterTilt = 0.24 + openAmount * 0.82;
    const targetInnerTilt = 0.16 + openAmount * 0.54;

    const rate = Math.min(1, delta * 3.2);
    for (const hinge of outerHingeRefs.current) {
      if (hinge) hinge.rotation.x += (targetOuterTilt - hinge.rotation.x) * rate;
    }
    for (const hinge of innerHingeRefs.current) {
      if (hinge) hinge.rotation.x += (targetInnerTilt - hinge.rotation.x) * rate;
    }
  });

  return (
    <group
      ref={flowerRef}
      position={[blossom.position[0], baseY + blossom.position[1], blossom.position[2]]}
      scale={blossom.scale}
      rotation={[0.56, 0, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(blossom);
      }}
    >
      {/* Glowing champagne-gold stamen center */}
      <mesh position={[0, 0.08, 0]}>
        <sphereGeometry args={[0.21, 18, 18]} />
        <meshStandardMaterial
          color="#e9d2a5"
          emissive="#e9d2a5"
          emissiveIntensity={isSelected ? 1.15 : 0.65}
          roughness={0.22}
        />
      </mesh>

      {/* Outer ring: yaw around Y first, then inner hinge pitches outward along local X */}
      {outerAngles.map((a, idx) => (
        <group key={`o-${idx}`} rotation={[0, a, 0]}>
          <group
            ref={(el) => {
              outerHingeRefs.current[idx] = el;
            }}
            rotation={[0.3, 0, 0]}
          >
            <mesh position={[0, 0.44, 0.08]} scale={[0.24, 0.52, 0.055]}>
              <sphereGeometry args={[1, 16, 16]} />
              <meshPhysicalMaterial
                color={blossom.color}
                emissive={blossom.color}
                emissiveIntensity={hovered || isSelected ? 0.46 : 0.2}
                roughness={0.18}
                iridescence={0.85}
                transparent
                opacity={0.92}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* Inner pearlescent petals */}
      {innerAngles.map((a, idx) => (
        <group key={`i-${idx}`} rotation={[0, a, 0]}>
          <group
            ref={(el) => {
              innerHingeRefs.current[idx] = el;
            }}
            rotation={[0.2, 0, 0]}
          >
            <mesh position={[0, 0.34, 0.06]} scale={[0.18, 0.38, 0.048]}>
              <sphereGeometry args={[1, 14, 14]} />
              <meshPhysicalMaterial
                color="#fff9f5"
                emissive={blossom.color}
                emissiveIntensity={0.26}
                roughness={0.14}
                iridescence={0.75}
                transparent
                opacity={0.94}
              />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/** Delicate 3D Glass Butterflies with sculpted curved wings reacting gently to cursor */
function DreamButterflies({ baseY }: { baseY: number }) {
  const groupRef = useRef<THREE.Group | null>(null);
  const pointerRef = useRef(new THREE.Vector2(0, 0));

  const wingGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.06);
    shape.bezierCurveTo(0.28, 0.52, 0.72, 0.48, 0.62, 0.12);
    shape.bezierCurveTo(0.54, -0.08, 0.36, -0.1, 0.24, -0.12);
    shape.bezierCurveTo(0.46, -0.22, 0.42, -0.52, 0.14, -0.42);
    shape.bezierCurveTo(0.04, -0.34, 0.01, -0.14, 0, -0.08);
    shape.closePath();
    return new THREE.ShapeGeometry(shape, 14);
  }, []);

  useEffect(() => {
    return () => wingGeometry.dispose();
  }, [wingGeometry]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.set(
        ((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1) * 5,
        (-(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1) * 3,
      );
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const specs = useMemo(
    () => [
      { cx: -2.1, cy: 0.75, cz: 0.6, speed: 0.48, phase: 0.3, color: '#f3c6d8', scale: 0.44 },
      { cx: 2.1, cy: 0.55, cz: 0.8, speed: 0.41, phase: 1.9, color: '#c9b9f1', scale: 0.4 },
      { cx: 0.1, cy: 1.05, cz: 0.2, speed: 0.52, phase: 3.4, color: '#b8c7f5', scale: 0.38 },
      { cx: -0.95, cy: -0.7, cz: 1.1, speed: 0.38, phase: 4.8, color: '#f7d7c4', scale: 0.36 },
    ],
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const grp = groupRef.current;
    if (!grp) return;

    grp.children.forEach((butterfly, idx) => {
      const s = specs[idx];
      if (!s) return;

      const pauseWave = Math.max(0.28, 0.68 + 0.46 * Math.sin(t * 0.5 + s.phase));
      const x = s.cx + Math.sin(t * s.speed + s.phase) * 1.1 * pauseWave;
      const y = baseY + s.cy + Math.cos(t * (s.speed * 1.3) + s.phase) * 0.48;
      const z = s.cz + Math.sin(t * 0.35 + s.phase) * 0.45;

      const dx = x - pointerRef.current.x;
      const dy = y - (baseY + pointerRef.current.y);
      const dist = Math.hypot(dx, dy);
      const dodge = Math.max(0, 1 - dist / 2.6) * 0.65;

      butterfly.position.set(x + dx * dodge * 0.4, y + dy * dodge * 0.35, z);
      butterfly.rotation.y = Math.sin(t * 0.6 + s.phase) * 0.45;
      butterfly.rotation.x = 0.32;

      const flapFreq = 5.4 + dodge * 4.5;
      const flap = 0.2 + Math.sin(t * flapFreq + s.phase) * 0.72;
      if (butterfly.children[0]) butterfly.children[0].rotation.y = flap;
      if (butterfly.children[1]) butterfly.children[1].rotation.y = Math.PI - flap;
    });
  });

  return (
    <group ref={groupRef}>
      {specs.map((s, idx) => (
        <group key={idx} position={[s.cx, baseY + s.cy, s.cz]} scale={s.scale}>
          {/* Right sculpted wing */}
          <mesh geometry={wingGeometry}>
            <meshPhysicalMaterial
              color={s.color}
              emissive={s.color}
              emissiveIntensity={0.42}
              roughness={0.08}
              iridescence={1}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Left sculpted wing */}
          <mesh geometry={wingGeometry} rotation={[0, Math.PI, 0]}>
            <meshPhysicalMaterial
              color="#fff9f5"
              emissive={s.color}
              emissiveIntensity={0.35}
              roughness={0.08}
              iridescence={1}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Wind-drifting floating blossom petals */
function DriftingPetals({ baseY }: { baseY: number }) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const count = 240;

  const { geometry, baseCoords } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#f6dce8'),
      new THREE.Color('#f3c6d8'),
      new THREE.Color('#c9b9f1'),
      new THREE.Color('#f7d7c4'),
    ];

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      base[i3] = (seededRandom(i * 5 + 11) - 0.5) * 14;
      base[i3 + 1] = (seededRandom(i * 5 + 12) - 0.5) * 7;
      base[i3 + 2] = (seededRandom(i * 5 + 13) - 0.5) * 6;

      pos[i3] = base[i3]!;
      pos[i3 + 1] = baseY + base[i3 + 1]!;
      pos[i3 + 2] = base[i3 + 2]!;

      const c = palette[i % palette.length] ?? palette[0];
      col[i3] = c.r;
      col[i3 + 1] = c.g;
      col[i3 + 2] = c.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return { geometry: geo, baseCoords: base };
  }, [baseY]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  useFrame((state) => {
    const posAttr = pointsRef.current?.geometry.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return;
    const t = state.clock.elapsedTime;
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const bx = baseCoords[i3] ?? 0;
      const by = baseCoords[i3 + 1] ?? 0;
      const bz = baseCoords[i3 + 2] ?? 0;

      const driftX = ((bx + t * 0.38 + 7) % 14) - 7;
      const fallY = ((by - t * 0.28 + 3.5) % 7) - 3.5;

      arr[i3] = driftX + Math.sin(t * 0.9 + i) * 0.25;
      arr[i3 + 1] = baseY + fallY;
      arr[i3 + 2] = bz + Math.cos(t * 0.7 + i) * 0.22;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        map={getSparkleTexture()}
        size={0.22}
        vertexColors
        transparent
        opacity={0.85}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export function BloomingGarden({
  baseY,
  blossoms,
  selectedBlossomId,
  onSelectBlossom,
  bloomBoost,
  approachFactor,
}: BloomingGardenProps) {
  const bloomValue = bloomBoost ? 1.15 : approachFactor;

  const { branchCurves, branchBlossoms } = useMemo(() => {
    const left = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.2, baseY + 1.45, -2.5),
      new THREE.Vector3(-4.0, baseY + 1.05, -1.9),
      new THREE.Vector3(-2.1, baseY + 1.35, -1.6),
    ]);
    const right = new THREE.CatmullRomCurve3([
      new THREE.Vector3(6.2, baseY + 1.5, -2.3),
      new THREE.Vector3(4.0, baseY + 1.05, -1.7),
      new THREE.Vector3(2.1, baseY + 1.35, -1.4),
    ]);

    const pts: Array<{ pos: [number, number, number]; color: string; scale: number }> = [];
    const samples = [0.22, 0.45, 0.68, 0.9];
    samples.forEach((u, idx) => {
      const lp = left.getPoint(u);
      const rp = right.getPoint(u);
      pts.push({
        pos: [lp.x, lp.y + 0.08, lp.z + 0.08],
        color: idx % 2 === 0 ? '#f6dce8' : '#f3c6d8',
        scale: 0.16 + (idx % 2) * 0.04,
      });
      pts.push({
        pos: [rp.x, rp.y + 0.08, rp.z + 0.08],
        color: idx % 2 === 0 ? '#f3c6d8' : '#fff9f5',
        scale: 0.16 + ((idx + 1) % 2) * 0.04,
      });
    });

    return { branchCurves: { left, right }, branchBlossoms: pts };
  }, [baseY]);

  return (
    <group>
      {/* Cherry blossom branches */}
      <mesh>
        <tubeGeometry args={[branchCurves.left, 24, 0.055, 8, false]} />
        <meshStandardMaterial color="#8f6c82" roughness={0.6} metalness={0.1} />
      </mesh>
      <mesh>
        <tubeGeometry args={[branchCurves.right, 24, 0.055, 8, false]} />
        <meshStandardMaterial color="#8f6c82" roughness={0.6} metalness={0.1} />
      </mesh>

      {/* Cherry blossom clusters along the boughs */}
      {branchBlossoms.map((cb, idx) => (
        <group key={`cb-${idx}`} position={cb.pos} scale={cb.scale}>
          {[0, 1, 2, 3, 4].map((p) => {
            const a = (p / 5) * Math.PI * 2;
            return (
              <mesh key={p} position={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0]}>
                <sphereGeometry args={[0.42, 10, 10]} />
                <meshStandardMaterial color={cb.color} emissive={cb.color} emissiveIntensity={0.25} />
              </mesh>
            );
          })}
          <mesh>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshStandardMaterial color="#e9d2a5" emissive="#e9d2a5" emissiveIntensity={0.4} />
          </mesh>
        </group>
      ))}

      {blossoms.map((b) => (
        <ProceduralFlower
          key={b.id}
          blossom={b}
          baseY={baseY}
          isSelected={selectedBlossomId === b.id}
          bloomFactor={bloomValue}
          onSelect={onSelectBlossom}
        />
      ))}

      <DreamButterflies baseY={baseY} />
      <DriftingPetals baseY={baseY} />
    </group>
  );
}
