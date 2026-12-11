import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seededRandom } from '../../utils/deviceTier';

interface CloudKingdomProps {
  baseY: number;
  visible: boolean;
}

/** World A: Floating Crystal Palace, Staircase, Pink/Lavender Clouds & Iridescent Bubbles */
export function CloudKingdom({ baseY, visible }: CloudKingdomProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const palaceRef = useRef<THREE.Group | null>(null);
  const bubblesRef = useRef<THREE.Group | null>(null);
  const cloudsRef = useRef<THREE.Group | null>(null);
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

  const cloudPuffs = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        pos: [
          (seededRandom(i * 6 + 1) - 0.5) * 14,
          (seededRandom(i * 6 + 2) - 0.5) * 5.5,
          -4.5 - seededRandom(i * 6 + 3) * 6,
        ] as [number, number, number],
        scale: 1.1 + seededRandom(i * 6 + 4) * 1.4,
        color: i % 2 === 0 ? '#f6dce8' : '#c9b9f1',
        phase: seededRandom(i * 6 + 5) * Math.PI * 2,
      })),
    [],
  );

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

    if (palaceRef.current) {
      palaceRef.current.position.y =
        baseY + 0.4 + Math.sin(t * 0.42) * 0.14 + Math.cos(t * 0.27) * 0.06;
      palaceRef.current.rotation.y = Math.sin(t * 0.14) * 0.12;
    }

    if (cloudsRef.current) {
      cloudsRef.current.children.forEach((puff, idx) => {
        const spec = cloudPuffs[idx];
        if (!spec) return;
        puff.position.x = spec.pos[0] + Math.sin(t * 0.18 + spec.phase) * 0.45;
        puff.position.y = baseY + spec.pos[1] + Math.cos(t * 0.24 + spec.phase) * 0.18;
      });
    }

    if (bubblesRef.current) {
      bubblesRef.current.children.forEach((b, idx) => {
        const spec = bubbles[idx];
        if (!spec) return;
        b.position.y = baseY + spec.pos[1] + Math.sin(t * 0.65 + spec.phase) * 0.38;
        b.position.x = spec.pos[0] + Math.cos(t * 0.42 + spec.phase) * 0.22;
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

      {/* Soft Pink & Lavender Volumetric Cloud Puffs */}
      <group ref={cloudsRef}>
        {cloudPuffs.map((puff, idx) => (
          <group key={idx} position={[puff.pos[0], baseY + puff.pos[1], puff.pos[2]]} scale={puff.scale}>
            <mesh>
              <sphereGeometry args={[0.9, 16, 14]} />
              <meshStandardMaterial
                color={puff.color}
                emissive={puff.color}
                emissiveIntensity={0.18}
                roughness={0.95}
                transparent
                opacity={0.28}
              />
            </mesh>
            <mesh position={[0.7, -0.15, 0.1]}>
              <sphereGeometry args={[0.68, 14, 12]} />
              <meshStandardMaterial
                color={puff.color}
                roughness={0.95}
                transparent
                opacity={0.24}
              />
            </mesh>
          </group>
        ))}
      </group>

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
