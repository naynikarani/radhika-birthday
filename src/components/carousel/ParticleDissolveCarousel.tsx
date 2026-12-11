import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { MemoryItem } from '../../data/memories';
import type { DeviceCapabilities } from '../../utils/deviceTier';
import {
  createParticleSimulation,
  type ParticleSimulationSystem,
} from './ParticleSimulation';
import dissolveFrag from './shaders/dissolve.frag?raw';
import dissolveVert from './shaders/dissolve.vert?raw';
import particleFrag from './shaders/particle.frag?raw';
import particleVert from './shaders/particle.vert?raw';

interface ParticleDissolveCarouselProps {
  memories: readonly MemoryItem[];
  capabilities: DeviceCapabilities;
  experienceActive: boolean;
  onLoadedProgress?: (loaded: number, total: number) => void;
  onInspectMemory?: (memory: MemoryItem) => void;
}

const AUTOPLAY_SPEEDS = [
  { label: 'Gentle', ms: 6200 },
  { label: 'Dreamy', ms: 4800 },
  { label: 'Lively', ms: 3400 },
] as const;

export function ParticleDissolveCarousel({
  memories,
  capabilities,
  experienceActive,
  onLoadedProgress,
  onInspectMemory,
}: ParticleDissolveCarouselProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<ParticleSimulationSystem | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);
  const experienceActiveRef = useRef(experienceActive);
  const resumeRafRef = useRef<(() => void) | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [speedIndex, setSpeedIndex] = useState(1);
  const [transitionPct, setTransitionPct] = useState(100);
  const [isWebGL2Active, setIsWebGL2Active] = useState(capabilities.webgl2Supported);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const animRef = useRef({
    fromIndex: 0,
    toIndex: 0,
    progress: 1,
    animating: false,
    startTime: 0,
    durationMs: 2250,
    pulse: 0,
  });

  const pointerRef = useRef({
    x: 0.5,
    y: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    velX: 0,
    velY: 0,
    hover: 0,
    targetHover: 0,
  });

  const startTransition = useCallback(
    (fromIdx: number, toIdx: number) => {
      const total = memories.length;
      const safeFrom = ((fromIdx % total) + total) % total;
      const safeTo = ((toIdx % total) + total) % total;

      const anim = animRef.current;
      anim.fromIndex = safeFrom;
      anim.toIndex = safeTo;
      anim.progress = 0;
      anim.animating = true;
      anim.startTime = performance.now();

      simRef.current?.applyTransitionPair(safeFrom, safeTo);
      setPrevIndex(safeFrom);
      setActiveIndex(safeTo);
      setTransitionPct(0);
    },
    [memories.length],
  );

  const goToIndex = useCallback(
    (nextIndex: number) => {
      const total = memories.length;
      const normalized = ((nextIndex % total) + total) % total;
      const current = animRef.current.toIndex;
      if (normalized === current && !animRef.current.animating) {
        animRef.current.pulse = 1;
        return;
      }
      startTransition(current, normalized);
    },
    [memories.length, startTransition],
  );

  const handleReplayTransition = useCallback(() => {
    const fromIdx =
      prevIndex === activeIndex
        ? (activeIndex - 1 + memories.length) % memories.length
        : prevIndex;
    startTransition(fromIdx, activeIndex);
  }, [activeIndex, memories.length, prevIndex, startTransition]);

  const triggerPulse = useCallback(() => {
    animRef.current.pulse = 1;
  }, []);

  // Pause RAF loop while intro runs and resize + resume immediately once experience becomes active
  useEffect(() => {
    experienceActiveRef.current = experienceActive;
    if (experienceActive) {
      resizeFnRef.current?.();
      resumeRafRef.current?.();
      const id = window.requestAnimationFrame(() => resizeFnRef.current?.());
      return () => window.cancelAnimationFrame(id);
    }
  }, [experienceActive]);

  // Autoplay loop only runs once the visitor is inside the experience
  useEffect(() => {
    if (!experienceActive || !autoPlay || memories.length < 2 || !ready) return;
    const intervalMs = AUTOPLAY_SPEEDS[speedIndex]?.ms ?? 4800;
    const id = window.setInterval(() => {
      const current = animRef.current.toIndex;
      const next = (current + 1) % memories.length;
      startTransition(current, next);
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [autoPlay, experienceActive, memories.length, ready, speedIndex, startTransition]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !capabilities.webgl2Supported) {
      queueMicrotask(() => {
        setIsWebGL2Active(false);
        setReady(true);
      });
      return;
    }

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let quadGeo: THREE.PlaneGeometry | null = null;
    let glassBackingGeo: THREE.BoxGeometry | null = null;
    let frameGeo: THREE.EdgesGeometry | null = null;
    let quadMat: THREE.RawShaderMaterial | null = null;
    let particleMat: THREE.RawShaderMaterial | null = null;
    let glassBackingMat: THREE.MeshPhysicalMaterial | null = null;
    let frameMat: THREE.LineBasicMaterial | null = null;
    let simSystem: ParticleSimulationSystem | null = null;

    const canvas = document.createElement('canvas');
    canvas.className = 'carousel-webgl2-canvas';
    const gl2 = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });

    if (!gl2) {
      queueMicrotask(() => {
        setIsWebGL2Active(false);
        setReady(true);
      });
      return;
    }

    container.appendChild(canvas);

    renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl2,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, capabilities.maxDpr));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 3 / 4, 0.1, 30);
    camera.position.set(0, 0, 6.2);

    const keyLight = new THREE.DirectionalLight('#fff5eb', 1.6);
    keyLight.position.set(3, 5, 6);
    const rimLight = new THREE.PointLight('#f3c6d8', 2.4, 15);
    rimLight.position.set(-4, -2, 4);
    const lavLight = new THREE.PointLight('#c9b9f1', 2.0, 15);
    lavLight.position.set(4, 2, 3);
    scene.add(keyLight, rimLight, lavLight);

    const group = new THREE.Group();
    scene.add(group);

    const resize = () => {
      if (!renderer || disposed) return;
      const rect = container.getBoundingClientRect();
      const w = rect.width > 10 ? rect.width : 390;
      const h = rect.height > 10 ? rect.height : 520;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resizeFnRef.current = resize;
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    void createParticleSimulation(
      memories,
      capabilities.carouselParticles,
      onLoadedProgress,
    )
      .then((sim) => {
        if (disposed || !renderer) {
          sim.dispose();
          return;
        }

        simSystem = sim;
        simRef.current = sim;

        const initTex = sim.photos[0]?.texture ?? new THREE.Texture();

        glassBackingGeo = new THREE.BoxGeometry(sim.width + 0.24, sim.height + 0.24, 0.08);
        glassBackingMat = new THREE.MeshPhysicalMaterial({
          color: '#f6dce8',
          roughness: 0.14,
          metalness: 0.12,
          iridescence: 0.9,
          transparent: true,
          opacity: 0.22,
        });
        const glassMesh = new THREE.Mesh(glassBackingGeo, glassBackingMat);
        glassMesh.position.z = -0.08;
        group.add(glassMesh);

        quadGeo = new THREE.PlaneGeometry(sim.width, sim.height, 24, 32);
        quadMat = new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: dissolveVert,
          fragmentShader: dissolveFrag,
          transparent: true,
          depthWrite: false,
          uniforms: {
            uTexFrom: { value: initTex },
            uTexTo: { value: initTex },
            uProgress: { value: 1 },
            uTime: { value: 0 },
            uMouse: { value: new THREE.Vector2(0.5, 0.5) },
            uHover: { value: 0 },
            uPulse: { value: 0 },
          },
        });
        const quadMesh = new THREE.Mesh(quadGeo, quadMat);
        group.add(quadMesh);

        particleMat = new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: particleVert,
          fragmentShader: particleFrag,
          transparent: true,
          depthWrite: false,
          blending: THREE.NormalBlending,
          uniforms: {
            uProgress: { value: 1 },
            uTime: { value: 0 },
            uDpr: { value: renderer.getPixelRatio() },
            uMouse: { value: new THREE.Vector2(0.5, 0.5) },
            uMouseVel: { value: new THREE.Vector2(0, 0) },
            uHover: { value: 0 },
            uPulse: { value: 0 },
            uIntensity: { value: capabilities.prefersReducedMotion ? 0.35 : 1.0 },
          },
        });
        const particlePoints = new THREE.Points(sim.geometry, particleMat);
        particlePoints.position.z = 0.03;
        group.add(particlePoints);

        const boxPlane = new THREE.PlaneGeometry(sim.width + 0.24, sim.height + 0.24);
        frameGeo = new THREE.EdgesGeometry(boxPlane);
        boxPlane.dispose();
        frameMat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#e9d2a5'),
          transparent: true,
          opacity: 0.58,
        });
        const frameLines = new THREE.LineSegments(frameGeo, frameMat);
        frameLines.position.z = -0.02;
        group.add(frameLines);

        // Compile and verify programs immediately to catch any WebGL2 shader issue early
        renderer.compile(scene, camera);
        const programs = renderer.info.programs ?? [];
        const hasCompileError = programs.some((prog) => {
          const diagnostics = (prog as { diagnostics?: { runnable?: boolean } }).diagnostics;
          return diagnostics && diagnostics.runnable === false;
        });

        if (hasCompileError) {
          setIsWebGL2Active(false);
          setLoadError('Using fallback portrait view (shader check failed).');
          setReady(true);
          return;
        }

        resize();
        setReady(true);

        let lastPctPush = 0;
        let rafRunning = false;

        const renderFrame = (now: number) => {
          if (disposed || !renderer || !quadMat || !particleMat || !simSystem) return;

          const anim = animRef.current;
          if (anim.animating) {
            const elapsed = now - anim.startTime;
            const raw = Math.min(1, elapsed / anim.durationMs);
            anim.progress =
              raw < 0.5
                ? 16 * raw * raw * raw * raw * raw
                : 1 - Math.pow(-2 * raw + 2, 5) / 2;

            if (raw >= 1) {
              anim.progress = 1;
              anim.animating = false;
              anim.fromIndex = anim.toIndex;
              simSystem.applyTransitionPair(anim.toIndex, anim.toIndex);
              setTransitionPct(100);
            } else if (now - lastPctPush > 60) {
              lastPctPush = now;
              setTransitionPct(Math.round(anim.progress * 100));
            }
          }

          if (anim.pulse > 0.002) {
            anim.pulse *= 0.94;
          } else {
            anim.pulse = 0;
          }

          const ptr = pointerRef.current;
          const prevX = ptr.x;
          const prevY = ptr.y;
          ptr.x += (ptr.targetX - ptr.x) * 0.1;
          ptr.y += (ptr.targetY - ptr.y) * 0.1;
          ptr.velX = (ptr.x - prevX) * 4.2;
          ptr.velY = (ptr.y - prevY) * 4.2;
          ptr.hover += (ptr.targetHover - ptr.hover) * 0.09;

          const timeSec = now * 0.001;
          const floatY =
            Math.sin(timeSec * 0.72) * 0.06 + Math.cos(timeSec * 1.15) * 0.025;
          const floatRotZ = Math.sin(timeSec * 0.45) * 0.018;
          const targetRotY = (ptr.x - 0.5) * 0.25 * ptr.hover + Math.sin(timeSec * 0.38) * 0.03;
          const targetRotX = -(ptr.y - 0.5) * 0.2 * ptr.hover;

          group.position.y += (floatY - group.position.y) * 0.08;
          group.rotation.y += (targetRotY - group.rotation.y) * 0.07;
          group.rotation.x += (targetRotX - group.rotation.x) * 0.07;
          group.rotation.z += (floatRotZ - group.rotation.z) * 0.06;

          const fromTex = simSystem.photos[anim.fromIndex]?.texture;
          const toTex = simSystem.photos[anim.toIndex]?.texture;

          if (fromTex) quadMat.uniforms.uTexFrom.value = fromTex;
          if (toTex) quadMat.uniforms.uTexTo.value = toTex;
          quadMat.uniforms.uProgress.value = anim.progress;
          quadMat.uniforms.uTime.value = timeSec;
          (quadMat.uniforms.uMouse.value as THREE.Vector2).set(ptr.x, ptr.y);
          quadMat.uniforms.uHover.value = ptr.hover;
          quadMat.uniforms.uPulse.value = anim.pulse;

          particleMat.uniforms.uProgress.value = anim.progress;
          particleMat.uniforms.uTime.value = timeSec;
          particleMat.uniforms.uDpr.value = renderer.getPixelRatio();
          (particleMat.uniforms.uMouse.value as THREE.Vector2).set(ptr.x, ptr.y);
          (particleMat.uniforms.uMouseVel.value as THREE.Vector2).set(ptr.velX, ptr.velY);
          particleMat.uniforms.uHover.value = ptr.hover;
          particleMat.uniforms.uPulse.value = anim.pulse;

          const dissolveFade = 1 - Math.sin(anim.progress * Math.PI) * 0.85;
          if (frameMat) frameMat.opacity = 0.58 * dissolveFade;
          if (glassBackingMat) glassBackingMat.opacity = 0.22 * dissolveFade;

          renderer.render(scene, camera);
          if (experienceActiveRef.current) {
            rafId = window.requestAnimationFrame(renderFrame);
          } else {
            rafRunning = false;
          }
        };

        const startLoop = () => {
          if (disposed || rafRunning) return;
          rafRunning = true;
          rafId = window.requestAnimationFrame(renderFrame);
        };
        resumeRafRef.current = startLoop;

        // Render initial frame once ready; start continuous RAF only when experience is active
        renderFrame(performance.now());
      })
      .catch((err: unknown) => {
        if (!disposed) {
          setIsWebGL2Active(false);
          setLoadError(
            err instanceof Error ? err.message : 'Unable to initialize photograph particles.',
          );
          setReady(true);
        }
      });

    return () => {
      disposed = true;
      resizeFnRef.current = null;
      resumeRafRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      simRef.current = null;
      simSystem?.dispose();
      quadGeo?.dispose();
      glassBackingGeo?.dispose();
      frameGeo?.dispose();
      quadMat?.dispose();
      particleMat?.dispose();
      glassBackingMat?.dispose();
      frameMat?.dispose();
      renderer?.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [capabilities, memories, onLoadedProgress]);

  const currentMemory = memories[activeIndex] ?? memories[0];
  const showFallbackImage = !ready || !isWebGL2Active || Boolean(loadError);

  return (
    <section
      id="particle-carousel"
      className="carousel-realm"
      aria-label="Stardust Memory Carousel"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') goToIndex(activeIndex - 1);
        if (e.key === 'ArrowRight') goToIndex(activeIndex + 1);
      }}
    >
      <div className="realm-header">
        <span className="realm-eyebrow">Memories Turned Into Stardust</span>
        <h2 className="realm-title">A Carousel of Shifting Dreams</h2>
        <p className="realm-subtitle">
          Every portrait floats in pearlescent glass—dissolving into swirling galaxies of rose and
          lavender stardust before blooming back into the next moment.
        </p>
      </div>

      <div className="carousel-monolith">
        <div
          className="carousel-viewport"
          ref={mountRef}
          onClick={triggerPulse}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
            const ny = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
            pointerRef.current.targetX = Math.max(0, Math.min(1, nx));
            pointerRef.current.targetY = Math.max(0, Math.min(1, ny));
            pointerRef.current.targetHover = 1;
          }}
          onPointerLeave={() => {
            pointerRef.current.targetHover = 0;
          }}
        >
          {/* Guaranteed visible photograph while loading or if WebGL2 falls back */}
          {showFallbackImage && (
            <div className="carousel-fallback" aria-hidden={ready && isWebGL2Active}>
              {memories.map((mem, idx) => (
                <img
                  key={mem.id}
                  src={mem.src}
                  alt={mem.alt}
                  className={idx === activeIndex ? 'is-active' : ''}
                />
              ))}
            </div>
          )}

          {loadError && (
            <div className="carousel-error-banner" role="status">
              {loadError}
            </div>
          )}

          <div className="viewport-hud-top">
            <span className="hud-chip">
              <i className="hud-spark" aria-hidden="true">
                ✦
              </i>
              <span>{ready ? 'Stardust Frame' : 'Gathering Stardust…'}</span>
            </span>
            <button
              type="button"
              className="hud-chip hud-chip-btn"
              onClick={(e) => {
                e.stopPropagation();
                onInspectMemory?.(currentMemory);
              }}
            >
              View Closer ↗
            </button>
          </div>

          <div className="viewport-hud-bottom">
            <span>Touch or glide to stir the stardust · Tap portrait for a sparkle burst</span>
          </div>
        </div>

        <div className="carousel-console">
          <div className="console-story" key={currentMemory.id}>
            <span className="console-label">{currentMemory.poeticTag}</span>
            <h3 className="console-title">{currentMemory.title}</h3>
            <p className="console-subtitle">{currentMemory.subtitle}</p>
            <p className="console-caption">{currentMemory.caption}</p>
          </div>

          <div className="progress-meter" aria-label="Memory reconstruction progress">
            <div className="progress-meta">
              <span>Stardust Flow</span>
              <span>{transitionPct < 100 ? `Dreaming… ${transitionPct}%` : 'In Full Bloom'}</span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${transitionPct}%` }}
              />
            </div>
          </div>

          <div className="console-controls">
            <button
              type="button"
              className="luxury-btn"
              onClick={() => goToIndex(activeIndex - 1)}
              aria-label="Previous memory"
            >
              ← Previous
            </button>
            <button
              type="button"
              className="luxury-btn luxury-btn-gold"
              onClick={handleReplayTransition}
            >
              ✧ Replay Stardust
            </button>
            <button
              type="button"
              className="luxury-btn"
              onClick={() => goToIndex(activeIndex + 1)}
              aria-label="Next memory"
            >
              Next →
            </button>
          </div>

          <div className="autoplay-row">
            <button
              type="button"
              className={`chip-toggle ${autoPlay ? 'is-active' : ''}`}
              onClick={() => setAutoPlay((v) => !v)}
            >
              {autoPlay ? 'Autoplay: Gentle Drift' : 'Autoplay: Resting'}
            </button>

            <div className="speed-pills" role="group" aria-label="Autoplay pace">
              {AUTOPLAY_SPEEDS.map((sp, idx) => (
                <button
                  key={sp.label}
                  type="button"
                  className={`speed-pill ${speedIndex === idx ? 'is-active' : ''}`}
                  onClick={() => {
                    setSpeedIndex(idx);
                    setAutoPlay(true);
                  }}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="thumbnail-dock" role="tablist" aria-label="Choose a photograph">
            {memories.map((mem, idx) => (
              <button
                key={mem.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                className={`dock-thumb ${idx === activeIndex ? 'is-active' : ''}`}
                onClick={() => goToIndex(idx)}
              >
                <img src={mem.src} alt={mem.title} />
                <span className="dock-index">♡</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
