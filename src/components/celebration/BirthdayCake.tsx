import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CandleSystem } from './CandleSystem';
import { CelebrationParticles } from './CelebrationParticles';

interface BirthdayCakeProps {
  baseY: number;
  candlesLit: boolean;
  burstTrigger: number;
  onToggleCandles: () => void;
}

export function BirthdayCake({
  baseY,
  candlesLit,
  burstTrigger,
  onToggleCandles,
}: BirthdayCakeProps) {
  const cakeGroupRef = useRef<THREE.Group | null>(null);
  const floatStarsRef = useRef<THREE.Group | null>(null);
  const [hovered, setHovered] = useState(false);

  const pearlAngles = useMemo(
    () => Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2),
    [],
  );
  const upperPearlAngles = useMemo(
    () => Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2),
    [],
  );
  const floralAngles = useMemo(
    () => Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2),
    [],
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const grp = cakeGroupRef.current;
    if (grp) {
      grp.rotation.y += delta * 0.14;
      grp.position.y = baseY - 0.65 + Math.sin(t * 0.85) * 0.055;
      const s = hovered ? 1.035 : 1.0;
      grp.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, delta * 5));
    }

    if (floatStarsRef.current) {
      floatStarsRef.current.rotation.y -= delta * 0.32;
      floatStarsRef.current.position.y = Math.sin(t * 1.1) * 0.06;
    }
  });

  return (
    <group>
      <group
        ref={cakeGroupRef}
        position={[0, baseY - 0.65, 0.35]}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        {/* Pearlescent champagne-gold pedestal stand */}
        <mesh position={[0, -0.58, 0]}>
          <cylinderGeometry args={[0.35, 0.68, 0.36, 40]} />
          <meshPhysicalMaterial
            color="#e9d2a5"
            metalness={0.82}
            roughness={0.16}
            iridescence={0.6}
          />
        </mesh>
        <mesh position={[0, -0.36, 0]}>
          <cylinderGeometry args={[1.64, 1.56, 0.1, 48]} />
          <meshPhysicalMaterial
            color="#fff9f5"
            metalness={0.35}
            roughness={0.14}
            iridescence={0.8}
          />
        </mesh>

        {/* Bottom tier: soft powder-pink buttercream */}
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[1.32, 1.36, 0.78, 48]} />
          <meshStandardMaterial color="#f3c6d8" roughness={0.32} metalness={0.08} />
        </mesh>
        {/* Bottom tier pearl-white icing drip cap */}
        <mesh position={[0, 0.48, 0]}>
          <cylinderGeometry args={[1.35, 1.35, 0.09, 48]} />
          <meshStandardMaterial color="#fff9f5" roughness={0.22} metalness={0.05} />
        </mesh>
        {/* Piped pearl border around bottom tier */}
        {pearlAngles.map((a, idx) => (
          <mesh
            key={`b-${idx}`}
            position={[Math.cos(a) * 1.34, -0.28, Math.sin(a) * 1.34]}
          >
            <sphereGeometry args={[0.065, 12, 12]} />
            <meshPhysicalMaterial
              color="#fff9f5"
              roughness={0.16}
              iridescence={0.6}
            />
          </mesh>
        ))}

        {/* Delicate 3D floral blossoms around the lower terrace */}
        {floralAngles.map((a, idx) => (
          <group
            key={`fl-${idx}`}
            position={[Math.cos(a) * 1.15, 0.56, Math.sin(a) * 1.15]}
            scale={0.18}
          >
            {[0, 1, 2, 3, 4].map((p) => {
              const pa = (p / 5) * Math.PI * 2;
              return (
                <mesh
                  key={p}
                  position={[Math.cos(pa) * 0.55, 0.1, Math.sin(pa) * 0.55]}
                >
                  <sphereGeometry args={[0.45, 10, 10]} />
                  <meshStandardMaterial
                    color={idx % 2 === 0 ? '#f6dce8' : '#c9b9f1'}
                    roughness={0.25}
                  />
                </mesh>
              );
            })}
            <mesh position={[0, 0.2, 0]}>
              <sphereGeometry args={[0.25, 10, 10]} />
              <meshStandardMaterial color="#e9d2a5" emissive="#e9d2a5" emissiveIntensity={0.35} />
            </mesh>
          </group>
        ))}

        {/* Champagne filigree collar */}
        <mesh position={[0, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.96, 0.03, 12, 56]} />
          <meshStandardMaterial color="#e9d2a5" metalness={0.88} roughness={0.16} />
        </mesh>

        {/* Upper tier: soft lavender-blush cream */}
        <mesh position={[0, 0.94, 0]}>
          <cylinderGeometry args={[0.92, 0.95, 0.78, 48]} />
          <meshStandardMaterial color="#d8caef" roughness={0.3} metalness={0.08} />
        </mesh>
        {/* Upper frosting crown */}
        <mesh position={[0, 1.36, 0]}>
          <cylinderGeometry args={[0.95, 0.95, 0.1, 48]} />
          <meshStandardMaterial color="#fff9f5" roughness={0.2} metalness={0.05} />
        </mesh>
        {/* Piped gold-pearl dots on upper tier */}
        {upperPearlAngles.map((a, idx) => (
          <mesh
            key={`u-${idx}`}
            position={[Math.cos(a) * 0.94, 1.32, Math.sin(a) * 0.94]}
          >
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshStandardMaterial color="#e9d2a5" metalness={0.82} roughness={0.18} />
          </mesh>
        ))}

        {/* Tiny floating stars/pearls orbiting above the cake */}
        <group ref={floatStarsRef}>
          {[0, 1, 2, 3].map((i) => {
            const a = (i / 4) * Math.PI * 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(a) * 1.45, 1.75 + (i % 2) * 0.25, Math.sin(a) * 1.45]}
              >
                <octahedronGeometry args={[0.085, 0]} />
                <meshStandardMaterial
                  color="#e9d2a5"
                  emissive="#f6dce8"
                  emissiveIntensity={0.85}
                />
              </mesh>
            );
          })}
        </group>

        {/* Glowing 5-Candle System */}
        <CandleSystem lit={candlesLit} onToggleCandles={onToggleCandles} />
      </group>

      {/* Outward Pastel & Gold Celebration Burst */}
      <CelebrationParticles
        burstTrigger={burstTrigger}
        origin={[0, baseY + 0.95, 0.35]}
      />
    </group>
  );
}
