import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getSparkleTexture } from '../../utils/deviceTier';

interface CursorRibbonProps {
  enabled: boolean;
}

const TRAIL_POINTS = 34;

export function CursorRibbon({ enabled }: CursorRibbonProps) {
  const { camera } = useThree();
  const pointsRef = useRef<THREE.Points | null>(null);
  const pointerNdcRef = useRef(new THREE.Vector2(0, 0));
  const hasMovedRef = useRef(false);

  const trailCoordsRef = useRef<THREE.Vector3[]>(
    Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3(0, 0, -20)),
  );

  const { geometry, sizes } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TRAIL_POINTS * 3);
    const colors = new Float32Array(TRAIL_POINTS * 3);
    const sz = new Float32Array(TRAIL_POINTS);

    const blush = new THREE.Color('#f6dce8');
    const lav = new THREE.Color('#c9b9f1');
    const gold = new THREE.Color('#e9d2a5');
    const tmp = new THREE.Color();

    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const t = i / (TRAIL_POINTS - 1);
      tmp.lerpColors(gold, blush, Math.min(1, t * 1.4));
      if (t > 0.5) tmp.lerp(lav, (t - 0.5) * 2);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
      sz[i] = (1 - t) * 0.14 + 0.02;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geometry: geo, sizes: sz };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onMove = (e: PointerEvent) => {
      hasMovedRef.current = true;
      pointerNdcRef.current.set(
        (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
        -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1,
      );
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
    };
  }, [enabled]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const workingVecRef = useRef(new THREE.Vector3());
  const targetVecRef = useRef(new THREE.Vector3());

  useFrame((state) => {
    if (!enabled || !hasMovedRef.current) return;
    const posAttr = pointsRef.current?.geometry.getAttribute('position');
    if (!(posAttr instanceof THREE.BufferAttribute)) return;

    const workingVec = workingVecRef.current;
    const target = targetVecRef.current;
    const trailCoords = trailCoordsRef.current;

    // Unproject cursor onto a soft depth plane 5.2 units ahead of the camera
    workingVec.set(pointerNdcRef.current.x, pointerNdcRef.current.y, 0.5);
    workingVec.unproject(camera);
    const dir = workingVec.sub(camera.position).normalize();
    target.copy(camera.position).addScaledVector(dir, 5.2);

    const head = trailCoords[0]!;
    head.lerp(target, 0.35);

    const t = state.clock.elapsedTime;
    for (let i = 1; i < TRAIL_POINTS; i += 1) {
      const prev = trailCoords[i - 1]!;
      const curr = trailCoords[i]!;
      curr.lerp(prev, 0.42);
      curr.y += Math.sin(t * 3 + i * 0.4) * 0.003 * (sizes[i] ?? 0.05);
    }

    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const p = trailCoords[i]!;
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    }
    posAttr.needsUpdate = true;
  });

  if (!enabled) return null;

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        map={getSparkleTexture()}
        size={0.2}
        vertexColors
        transparent
        opacity={0.82}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}
