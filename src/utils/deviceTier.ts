import * as THREE from 'three';

let cachedSparkleTexture: THREE.CanvasTexture | null = null;

/** Shared soft radial glow texture so PointsMaterial renders round stardust instead of squares. */
export function getSparkleTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  if (cachedSparkleTexture) return cachedSparkleTexture;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(255, 249, 245, 0.82)');
  grad.addColorStop(0.7, 'rgba(255, 240, 248, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedSparkleTexture = new THREE.CanvasTexture(canvas);
  cachedSparkleTexture.needsUpdate = true;
  return cachedSparkleTexture;
}

export function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

export interface DeviceCapabilities {
  webgl2Supported: boolean;
  prefersReducedMotion: boolean;
  carouselParticles: number;
  tunnelParticles: number;
  ambientParticles: number;
  maxDpr: number;
  bloomEnabled: boolean;
}

export function detectDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined') {
    return {
      webgl2Supported: false,
      prefersReducedMotion: false,
      carouselParticles: 24000,
      tunnelParticles: 1800,
      ambientParticles: 900,
      maxDpr: 1.5,
      bloomEnabled: false,
    };
  }

  const prefersReducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let webgl2Supported = false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    webgl2Supported = Boolean(gl);
    if (gl) {
      const loseExt = gl.getExtension('WEBGL_lose_context');
      loseExt?.loseContext();
    }
  } catch {
    webgl2Supported = false;
  }

  const cores = navigator.hardwareConcurrency ?? 4;
  const isNarrow = window.innerWidth < 768;

  if (prefersReducedMotion) {
    return {
      webgl2Supported,
      prefersReducedMotion,
      carouselParticles: 24000,
      tunnelParticles: 1200,
      ambientParticles: 600,
      maxDpr: 1.5,
      bloomEnabled: true,
    };
  }

  if (isNarrow || cores <= 4) {
    return {
      webgl2Supported,
      prefersReducedMotion,
      carouselParticles: 40000,
      tunnelParticles: 2400,
      ambientParticles: 1100,
      maxDpr: 1.75,
      bloomEnabled: true,
    };
  }

  // Desktop capable hardware: >= 48,000 particles in the centerpiece carousel
  return {
    webgl2Supported,
    prefersReducedMotion,
    carouselParticles: 52800, // 220 x 240
    tunnelParticles: 3600,
    ambientParticles: 1800,
    maxDpr: 2,
    bloomEnabled: true,
  };
}
