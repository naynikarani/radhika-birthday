import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { KeepsakeData } from '../../data/messages';

interface KeepsakeUniverseProps {
  keepsakes: readonly KeepsakeData[];
  baseY: number;
  selectedId: string | null;
  onSelectKeepsake: (keepsake: KeepsakeData) => void;
}

interface KeepsakeArtifactProps {
  keepsake: KeepsakeData;
  baseY: number;
  isSelected: boolean;
  onSelect: (keepsake: KeepsakeData) => void;
}

function KeepsakeArtifact({
  keepsake,
  baseY,
  isSelected,
  onSelect,
}: KeepsakeArtifactProps) {
  const rootRef = useRef<THREE.Group | null>(null);
  const lidRef = useRef<THREE.Group | null>(null);
  const coreRef = useRef<THREE.Mesh | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const grp = rootRef.current;
    if (!grp) return;

    const bob =
      Math.sin(t * 0.95 + keepsake.position[0]) * 0.12 +
      Math.cos(t * 0.62 + keepsake.position[2]) * 0.04;
    grp.position.y = baseY + keepsake.position[1] + (isSelected ? 0.25 : bob);

    if (isSelected) {
      grp.rotation.y += (0 - grp.rotation.y) * Math.min(1, delta * 4);
      grp.rotation.x += (0.12 - grp.rotation.x) * Math.min(1, delta * 4);
    } else {
      grp.rotation.y += delta * (hovered ? 0.85 : 0.26);
      grp.rotation.x += (0 - grp.rotation.x) * Math.min(1, delta * 4);
    }

    const scale = isSelected ? 1.28 : hovered ? 1.12 : 1.0;
    grp.scale.lerp(new THREE.Vector3(scale, scale, scale), Math.min(1, delta * 5));

    if (lidRef.current) {
      const openAngle = isSelected ? -1.45 : 0;
      lidRef.current.rotation.x +=
        (openAngle - lidRef.current.rotation.x) * Math.min(1, delta * 4.5);
    }

    if (coreRef.current) {
      coreRef.current.rotation.y -= delta * (isSelected ? 1.25 : 0.42);
    }
  });

  return (
    <group
      ref={rootRef}
      position={[keepsake.position[0], baseY + keepsake.position[1], keepsake.position[2]]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(keepsake);
      }}
    >
      {/* 1. Floating Pearl Envelope */}
      {keepsake.kind === 'envelope' && (
        <group>
          <mesh>
            <boxGeometry args={[1.25, 0.85, 0.08]} />
            <meshPhysicalMaterial
              color="#fff9f5"
              roughness={0.14}
              metalness={0.15}
              transparent
              opacity={0.76}
              iridescence={0.95}
            />
          </mesh>
          <mesh position={[0, isSelected ? 0.34 : 0.02, 0.01]}>
            <planeGeometry args={[1.05, 0.68]} />
            <meshStandardMaterial
              color="#f6dce8"
              emissive="#f3c6d8"
              emissiveIntensity={isSelected ? 0.65 : 0.18}
            />
          </mesh>
          <group ref={lidRef} position={[0, 0.42, 0.045]}>
            <mesh position={[0, -0.22, 0]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[0.62, 0.44, 3]} />
              <meshPhysicalMaterial
                color="#f6dce8"
                metalness={0.25}
                roughness={0.12}
                iridescence={0.85}
                transparent
                opacity={0.82}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* 2. Celestial Glass Locket */}
      {keepsake.kind === 'locket' && (
        <group>
          <mesh position={[0, 0, -0.06]}>
            <cylinderGeometry args={[0.56, 0.56, 0.12, 36]} />
            <meshPhysicalMaterial
              color="#e9d2a5"
              metalness={0.88}
              roughness={0.16}
              iridescence={0.6}
            />
          </mesh>
          <mesh ref={coreRef} position={[0, 0, 0.02]}>
            <octahedronGeometry args={[0.28, 0]} />
            <meshStandardMaterial
              color="#f3c6d8"
              emissive="#f3c6d8"
              emissiveIntensity={isSelected ? 1.4 : 0.65}
              metalness={0.35}
              roughness={0.15}
            />
          </mesh>
          <group ref={lidRef} position={[0, 0.52, 0.04]}>
            <mesh position={[0, -0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.54, 0.54, 0.08, 36]} />
              <meshPhysicalMaterial
                color="#fff9f5"
                roughness={0.08}
                iridescence={1}
                transparent
                opacity={0.68}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* 3. Glowing Memory Crystal */}
      {keepsake.kind === 'crystal' && (
        <group>
          <mesh ref={coreRef}>
            <octahedronGeometry args={[0.58, 0]} />
            <meshPhysicalMaterial
              color="#c9b9f1"
              emissive="#9a82dc"
              emissiveIntensity={isSelected ? 1.1 : 0.45}
              metalness={0.15}
              roughness={0.08}
              iridescence={1}
              transparent
              opacity={0.86}
            />
          </mesh>
          <group ref={lidRef}>
            <mesh rotation={[Math.PI / 2.4, 0.25, 0]}>
              <torusGeometry args={[0.82, 0.028, 12, 64]} />
              <meshStandardMaterial
                color="#e9d2a5"
                emissive="#e9d2a5"
                emissiveIntensity={0.55}
                metalness={0.88}
                roughness={0.14}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* 4. Miniature Magical Storybook (Soft Rose-Lavender & Champagne Gold) */}
      {keepsake.kind === 'book' && (
        <group>
          <mesh position={[0, 0, -0.08]}>
            <boxGeometry args={[0.88, 1.15, 0.06]} />
            <meshStandardMaterial color="#b388b8" metalness={0.3} roughness={0.32} />
          </mesh>
          <mesh position={[0.02, 0, 0]}>
            <boxGeometry args={[0.78, 1.05, 0.1]} />
            <meshStandardMaterial
              color="#fff9f5"
              emissive="#f7d7c4"
              emissiveIntensity={isSelected ? 0.55 : 0.16}
            />
          </mesh>
          <group ref={lidRef} position={[0, 0, 0.08]}>
            <mesh>
              <boxGeometry args={[0.88, 1.15, 0.06]} />
              <meshStandardMaterial color="#c99ec4" metalness={0.35} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0, 0.04]}>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial
                color="#e9d2a5"
                emissive="#e9d2a5"
                emissiveIntensity={0.85}
                metalness={0.88}
                roughness={0.14}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* Ambient pearlescent halo ring beneath each keepsake */}
      <mesh position={[0, -0.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.58, 0.014, 8, 48]} />
        <meshStandardMaterial
          color={keepsake.color}
          emissive={keepsake.color}
          emissiveIntensity={hovered || isSelected ? 1.25 : 0.45}
          transparent
          opacity={0.72}
        />
      </mesh>
    </group>
  );
}

export function KeepsakeUniverse({
  keepsakes,
  baseY,
  selectedId,
  onSelectKeepsake,
}: KeepsakeUniverseProps) {
  return (
    <group>
      {keepsakes.map((keepsake) => (
        <KeepsakeArtifact
          key={keepsake.id}
          keepsake={keepsake}
          baseY={baseY}
          isSelected={selectedId === keepsake.id}
          onSelect={onSelectKeepsake}
        />
      ))}
    </group>
  );
}
