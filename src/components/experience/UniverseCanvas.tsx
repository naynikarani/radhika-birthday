import { useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { MemoryItem } from '../../data/memories';
import type { BlossomNote, HeartWish, KeepsakeData } from '../../data/messages';
import type { DeviceCapabilities } from '../../utils/deviceTier';
import { BirthdayCake } from '../celebration/BirthdayCake';
import { MemoryUniverse } from '../gallery/MemoryUniverse';
import { KeepsakeUniverse } from '../keepsakes/KeepsakeUniverse';
import { BloomingGarden } from './BloomingGarden';
import { CameraController } from './CameraController';
import { Environment } from './Environment';
import { HibiscusBloom } from './HibiscusBloom';
import type { IntroPhase } from './IntroSequence';

interface UniverseCanvasProps {
  capabilities: DeviceCapabilities;
  introPhase: IntroPhase;
  scrollProgress: number;
  worldY: number;
  memories: readonly MemoryItem[];
  selectedMemoryId: string | null;
  onSelectMemory: (memory: MemoryItem) => void;
  blossoms: readonly BlossomNote[];
  selectedBlossomId: string | null;
  onSelectBlossom: (blossom: BlossomNote) => void;
  hearts: readonly HeartWish[];
  selectedHeartId: string | null;
  onSelectHeart: (heart: HeartWish) => void;
  keepsakes: readonly KeepsakeData[];
  selectedKeepsakeId: string | null;
  onSelectKeepsake: (keepsake: KeepsakeData) => void;
  candlesLit: boolean;
  celebrationBurst: number;
  onToggleCandles: () => void;
  focusPosition: [number, number, number] | null;
  eventSource: HTMLElement | null;
  onCanvasReady: () => void;
}

function BloomPostProcessing({ enabled }: { enabled: boolean }) {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    if (!enabled) return null;
    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.36,
      0.7,
      0.78,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    return { composer, bloomPass, renderPass, outputPass };
  }, [camera, enabled, gl, scene, size.height, size.width]);

  useEffect(() => {
    if (!pipeline) return;
    pipeline.composer.setSize(size.width, size.height);
    pipeline.bloomPass.resolution.set(size.width, size.height);
  }, [pipeline, size.height, size.width]);

  useEffect(() => {
    return () => {
      if (!pipeline) return;
      pipeline.bloomPass.dispose();
      pipeline.outputPass.dispose();
      pipeline.composer.dispose();
    };
  }, [pipeline]);

  useFrame(() => {
  if (pipeline) {
    pipeline.composer.render();
  } else {
    gl.render(scene, camera);
  }
}, 1);

  return null;
}

export function UniverseCanvas({
  capabilities,
  introPhase,
  scrollProgress,
  worldY,
  memories,
  selectedMemoryId,
  onSelectMemory,
  blossoms,
  selectedBlossomId,
  onSelectBlossom,
  hearts,
  selectedHeartId,
  onSelectHeart,
  keepsakes,
  selectedKeepsakeId,
  onSelectKeepsake,
  candlesLit,
  celebrationBurst,
  onToggleCandles,
  focusPosition,
  eventSource,
  onCanvasReady,
}: UniverseCanvasProps) {
  if (!capabilities.webgl2Supported) {
    return <div className="universe-webgl-fallback" aria-hidden="true" />;
  }

  // Approach factor peaks cleanly as camera nears Blooming Sky (worldY = -36)
  const gardenDistance = Math.abs(worldY - -36);
  const approachFactor = Math.max(0.22, Math.min(1.05, 1.05 - gardenDistance / 11));

  return (
    <div className="universe-canvas-layer" aria-hidden="true">
      <Canvas
        dpr={[1, capabilities.maxDpr]}
        camera={{ fov: 46, near: 0.1, far: 140, position: [0, 0, 8.8] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        eventSource={eventSource ?? undefined}
        eventPrefix="client"
        onCreated={() => onCanvasReady()}
      >
        <CameraController
          introPhase={introPhase}
          worldY={worldY}
          focusPosition={focusPosition}
          reducedMotion={capabilities.prefersReducedMotion}
        />

        <Environment
          introPhase={introPhase}
          scrollProgress={scrollProgress}
          ambientCount={capabilities.ambientParticles}
          celebrationActive={!candlesLit}
          hearts={hearts}
          selectedHeartId={selectedHeartId}
          onSelectHeart={onSelectHeart}
          reducedMotion={capabilities.prefersReducedMotion}
        />

        <HibiscusBloom
          phase={introPhase}
          reducedMotion={capabilities.prefersReducedMotion}
        />

        {introPhase === 'done' && (
          <>
            {/* y = -18: 3D Memory Gallery in Celestial Dreamscape */}
            <MemoryUniverse
              memories={memories}
              baseY={-18}
              selectedId={selectedMemoryId}
              onSelectMemory={onSelectMemory}
            />

            {/* y = -36: Blooming Flower Dimension */}
            <BloomingGarden
              baseY={-36}
              blossoms={blossoms}
              selectedBlossomId={selectedBlossomId}
              onSelectBlossom={onSelectBlossom}
              bloomBoost={!candlesLit}
              approachFactor={approachFactor}
            />

            {/* y = -54: Fairytale Birthday Cake & Candles */}
            <BirthdayCake
              baseY={-54}
              candlesLit={candlesLit}
              burstTrigger={celebrationBurst}
              onToggleCandles={onToggleCandles}
            />

            {/* y = -72: Four Interactive 3D Keepsakes */}
            <KeepsakeUniverse
              keepsakes={keepsakes}
              baseY={-72}
              selectedId={selectedKeepsakeId}
              onSelectKeepsake={onSelectKeepsake}
            />
          </>
        )}

        <BloomPostProcessing enabled={false} />
      </Canvas>
    </div>
  );
}
