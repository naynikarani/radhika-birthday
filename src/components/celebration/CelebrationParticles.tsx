import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSparkleTexture, seededRandom } from '../../utils/deviceTier';

interface CelebrationParticlesProps {
  burstTrigger: number;
  origin: [number, number, number];
}

export function CelebrationParticles({
  burstTrigger,
  origin,
}: CelebrationParticlesProps) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const matRef = useRef<THREE.PointsMaterial | null>(null);
  const activeTimeRef = useRef(-1);

  const count = 1200;

  const { geometry, velocities } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#f6dce8'), // blush pink
      new THREE.Color('#f3c6d8'), // powder pink
      new THREE.Color('#c9b9f1'), // lavender
      new THREE.Color('#b8c7f5'), // periwinkle
      new THREE.Color('#e9d2a5'), // champagne gold
      new THREE.Color('#f7d7c4'), // soft peach
    ];

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const theta = seededRandom(i * 4 + 1) * Math.PI * 2;
      const phi = Math.acos(2 * seededRandom(i * 4 + 2) - 1);
      const speed = 2.0 + seededRandom(i * 4 + 3) * 5.8;

      vels[i3] = Math.sin(phi) * Math.cos(theta) * speed;
      vels[i3 + 1] = Math.abs(Math.cos(phi)) * speed + 1.6;
      vels[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const c = palette[i % palette.length] ?? palette[0];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    return { geometry: geo, velocities: vels };
  }, []);

  useEffect(() => {
    if (burstTrigger === 0) return;
    activeTimeRef.current = 0;
    const posAttr = pointsRef.current?.geometry.getAttribute('position');
    if (posAttr instanceof THREE.BufferAttribute) {
      (posAttr.array as Float32Array).fill(0);
      posAttr.needsUpdate = true;
    }
  }, [burstTrigger]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((_, delta) => {
    if (activeTimeRef.current < 0) return;

    const mat = matRef.current;
    const posAttr = pointsRef.current?.geometry.getAttribute('position');
    if (!mat || !(posAttr instanceof THREE.BufferAttribute)) return;

    activeTimeRef.current += delta;
    const t = activeTimeRef.current;

    if (t > 3.6) {
      activeTimeRef.current = -1;
      mat.opacity = 0;
      return;
    }

    mat.opacity = Math.max(0, 1 - t / 3.6);
    const arr = posAttr.array as Float32Array;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const vx = velocities[i3] ?? 0;
      const vy = velocities[i3 + 1] ?? 0;
      const vz = velocities[i3 + 2] ?? 0;

      const drag = 1 - Math.min(0.45, t * 0.13);
      arr[i3] = vx * t * drag;
      arr[i3 + 1] = vy * t * drag - 1.55 * t * t;
      arr[i3 + 2] = vz * t * drag;
    }

    posAttr.needsUpdate = true;
  });

  const sparkleMap = useMemo(() => getSparkleTexture(), []);

  return (
    <points ref={pointsRef} position={origin} geometry={geometry}>
      <pointsMaterial
        ref={matRef}
        map={sparkleMap}
        size={0.22}
        vertexColors
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}
