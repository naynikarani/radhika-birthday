import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MemoryItem } from '../../data/memories';
import { getSparkleTexture, seededRandom } from '../../utils/deviceTier';

interface FloatingPhotoProps {
  memory: MemoryItem;
  baseY: number;
  isSelected: boolean;
  onSelect: (memory: MemoryItem) => void;
}

export function FloatingPhoto({
  memory,
  baseY,
  isSelected,
  onSelect,
}: FloatingPhotoProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const haloRef = useRef<THREE.Points | null>(null);
  const [hovered, setHovered] = useState(false);

  const texture = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(memory.src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }, [memory.src]);

  // Delicate particle trail orbiting the glass portal
  const haloGeometry = useMemo(() => {
    const count = 88;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const r = 1.18 + seededRandom(i * 3 + 1) * 0.38;
      positions[i * 3] = Math.cos(a) * r * 0.82;
      positions[i * 3 + 1] = Math.sin(a) * r * 1.12;
      positions[i * 3 + 2] = (seededRandom(i * 3 + 2) - 0.5) * 0.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      texture.dispose();
      haloGeometry.dispose();
    };
  }, [haloGeometry, texture]);

  useEffect(() => {
    document.body.style.cursor = hovered ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const phaseOffset = useMemo(
    () => memory.position[0] * 0.65 + memory.position[2],
    [memory.position],
  );

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const t = state.clock.elapsedTime;
    const driftY =
      Math.sin(t * 0.68 + phaseOffset) * 0.09 +
      Math.cos(t * 1.07 + phaseOffset * 0.5) * 0.03;

    const targetY = baseY + memory.position[1] + (isSelected ? 0 : driftY);
    grp.position.y += (targetY - grp.position.y) * Math.min(1, delta * 3.8);

    const targetScale = isSelected ? 1.12 : hovered ? 1.07 : 1.0;
    grp.scale.lerp(
      new THREE.Vector3(targetScale, targetScale, targetScale),
      Math.min(1, delta * 4.5),
    );

    const targetRotX = isSelected ? 0 : hovered ? memory.rotation[0] * 0.2 : memory.rotation[0];
    const targetRotY = isSelected ? 0 : hovered ? memory.rotation[1] * 0.2 : memory.rotation[1];
    grp.rotation.x += (targetRotX - grp.rotation.x) * Math.min(1, delta * 4);
    grp.rotation.y += (targetRotY - grp.rotation.y) * Math.min(1, delta * 4);

    if (haloRef.current) {
      haloRef.current.rotation.z += delta * (hovered || isSelected ? 0.68 : 0.15);
      const s = hovered || isSelected ? 1.08 : 0.84;
      haloRef.current.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, delta * 4));
    }
  });

  return (
    <group
      ref={groupRef}
      position={[memory.position[0], baseY + memory.position[1], memory.position[2]]}
      rotation={memory.rotation}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(memory);
      }}
    >
      {/* Translucent pearlescent glass portal slab */}
      <mesh position={[0, 0, -0.05]}>
        <boxGeometry args={[1.68, 2.18, 0.06]} />
        <meshPhysicalMaterial
          color="#fff9f5"
          roughness={0.14}
          metalness={0.08}
          iridescence={0.9}
          transparent
          opacity={hovered || isSelected ? 0.42 : 0.26}
        />
      </mesh>

      {/* Champagne-gold & pastel pearlescent border */}
      <mesh position={[0, 0, -0.015]}>
        <boxGeometry args={[1.56, 2.06, 0.022]} />
        <meshPhysicalMaterial
          color={memory.accentColor}
          emissive={memory.accentColor}
          emissiveIntensity={hovered || isSelected ? 0.38 : 0.12}
          metalness={0.62}
          roughness={0.16}
          iridescence={0.75}
        />
      </mesh>

      {/* Crisp 3:4 textured 3D photograph plane */}
      <mesh position={[0, 0, 0.014]}>
        <planeGeometry args={[1.44, 1.92]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      {/* Surrounding round stardust aura */}
      <points ref={haloRef} geometry={haloGeometry}>
        <pointsMaterial
          map={getSparkleTexture()}
          color={hovered || isSelected ? '#f6dce8' : '#c9b9f1'}
          size={hovered || isSelected ? 0.14 : 0.08}
          transparent
          opacity={hovered || isSelected ? 0.92 : 0.48}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
