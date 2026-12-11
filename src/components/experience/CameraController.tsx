import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { IntroPhase } from './IntroSequence';

interface CameraControllerProps {
  introPhase: IntroPhase;
  worldY: number;
  focusPosition: [number, number, number] | null;
  reducedMotion: boolean;
}

export function CameraController({
  introPhase,
  worldY,
  focusPosition,
  reducedMotion,
}: CameraControllerProps) {
  const { camera } = useThree();

  const targets = useMemo(
    () => ({
      pos: new THREE.Vector3(0, 0, 18),
      lookAt: new THREE.Vector3(0, 0, 0),
      currentLookAt: new THREE.Vector3(0, 0, 0),
      pointer: new THREE.Vector2(0, 0),
    }),
    [],
  );

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      targets.pointer.set(nx, ny);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [targets]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const px = reducedMotion ? 0 : targets.pointer.x * 0.42;
    const py = reducedMotion ? 0 : targets.pointer.y * 0.25;

    const breatheX = reducedMotion ? 0 : Math.sin(t * 0.32) * 0.12;
    const breatheY = reducedMotion ? 0 : Math.cos(t * 0.26) * 0.08;

    if (introPhase !== 'done') {
      if (introPhase === 'darkness') {
        targets.pos.set(px * 0.25, py * 0.25, 8.8);
        targets.lookAt.set(0, 0, 1.4);
      } else if (introPhase === 'materialize') {
        targets.pos.set(px * 0.3, py * 0.28, 7.9);
        targets.lookAt.set(0, 0, 1.4);
      } else if (introPhase === 'bloom') {
        targets.pos.set(px * 0.35 + breatheX * 0.6, py * 0.3 + breatheY * 0.6, 6.9);
        targets.lookAt.set(0, -0.04, 1.4);
      } else if (introPhase === 'palace') {
        targets.pos.set(px * 0.35 + breatheX * 0.7, py * 0.25 + breatheY * 0.7, 6.6);
        targets.lookAt.set(0, 0.06, 1.2);
      } else {
        // Phase 5 dissolve -> glide smoothly into Cloud Kingdom
        targets.pos.set(px * 0.4 + breatheX, py * 0.3 + breatheY, 7.4);
        targets.lookAt.set(0, 0, -2.0);
      }
    } else if (focusPosition) {
      // Smoothly frame the selected 3D photo/flower/keepsake cleanly above the bottom detail card
      targets.pos.set(
        focusPosition[0] + px * 0.16,
        focusPosition[1] - 0.18 + py * 0.14,
        focusPosition[2] + 4.3,
      );
      targets.lookAt.set(focusPosition[0], focusPosition[1] - 0.16, focusPosition[2]);
    } else {
      targets.pos.set(px + breatheX, worldY + py + breatheY, 7.6);
      targets.lookAt.set(px * 0.16, worldY - 0.05, 0);
    }

    const damp = Math.min(1, delta * (introPhase === 'bloom' ? 1.5 : 2.6));
    camera.position.lerp(targets.pos, damp);
    targets.currentLookAt.lerp(targets.lookAt, damp);
    camera.lookAt(targets.currentLookAt);
  });

  return null;
}
