import * as THREE from 'three';
import type { MemoryItem } from '../../data/memories';

export interface SampledPhotoData {
  texture: THREE.Texture;
  colors: Float32Array;
  luminance: Float32Array;
}

export interface ParticleSimulationSystem {
  geometry: THREE.BufferGeometry;
  particleCount: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  photos: SampledPhotoData[];
  applyTransitionPair: (fromIndex: number, toIndex: number) => void;
  dispose: () => void;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load photograph: ${src}`));
    img.src = src;
  });
}

function sampleImagePixels(
  img: HTMLImageElement,
  cols: number,
  rows: number,
): SampledPhotoData {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const total = cols * rows;
  const colors = new Float32Array(total * 3);
  const luminance = new Float32Array(total);

  if (ctx) {
    // Draw photograph cropped cleanly with top-weighted framing so faces stay centered
    const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    const gridAspect = cols / rows;

    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (imgAspect > gridAspect) {
      sw = img.naturalHeight * gridAspect;
      sx = (img.naturalWidth - sw) * 0.5;
    } else {
      sh = img.naturalWidth / gridAspect;
      sy = (img.naturalHeight - sh) * 0.2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
    const pixels = ctx.getImageData(0, 0, cols, rows).data;

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        // Flip Y so particle coordinates match WebGL bottom-up UV space
        const srcRow = rows - 1 - y;
        const pIdx = (srcRow * cols + x) * 4;
        const outIdx = y * cols + x;

        const r = (pixels[pIdx] ?? 0) / 255;
        const g = (pixels[pIdx + 1] ?? 0) / 255;
        const b = (pixels[pIdx + 2] ?? 0) / 255;

        colors[outIdx * 3] = r;
        colors[outIdx * 3 + 1] = g;
        colors[outIdx * 3 + 2] = b;
        luminance[outIdx] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
    }
  }

  const texture = new THREE.Texture(img);
  // RawShaderMaterial reads raw texel values directly without linear/sRGB conversion
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return { texture, colors, luminance };
}

export async function createParticleSimulation(
  memories: readonly MemoryItem[],
  targetParticleBudget: number,
  onProgress?: (loaded: number, total: number) => void,
): Promise<ParticleSimulationSystem> {
  // Maintain 3:4 portrait aspect ratio for particle lattice
  const cols = Math.max(120, Math.round(Math.sqrt(targetParticleBudget * 0.75)));
  const rows = Math.max(160, Math.round(cols * (4 / 3)));
  const particleCount = cols * rows;

  const width = 3.0;
  const height = 4.0;

  let loadedCount = 0;
  const photos = await Promise.all(
    memories.map(async (memory) => {
      const img = await loadImageElement(memory.src);
      const sampled = sampleImagePixels(img, cols, rows);
      loadedCount += 1;
      onProgress?.(loadedCount, memories.length);
      return sampled;
    }),
  );

  const positions = new Float32Array(particleCount * 3);
  const uvs = new Float32Array(particleCount * 2);
  const seeds = new Float32Array(particleCount * 3);
  const colorFrom = new Float32Array(particleCount * 3);
  const colorTo = new Float32Array(particleCount * 3);
  const lumaFrom = new Float32Array(particleCount);
  const lumaTo = new Float32Array(particleCount);

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      const u = (x + 0.5) / cols;
      const v = (y + 0.5) / rows;

      positions[idx * 3] = (u - 0.5) * width;
      positions[idx * 3 + 1] = (v - 0.5) * height;
      positions[idx * 3 + 2] = 0;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      // Deterministic pseudo-random per-particle seed
      const s1 = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const s2 = Math.abs(Math.sin(x * 39.346 + y * 11.135) * 24634.6345) % 1;
      const s3 = Math.abs(Math.sin(x * 73.156 + y * 52.235) * 65432.1234) % 1;

      seeds[idx * 3] = s1;
      seeds[idx * 3 + 1] = s2;
      seeds[idx * 3 + 2] = s3;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const colorFromAttr = new THREE.BufferAttribute(colorFrom, 3);
  colorFromAttr.setUsage(THREE.DynamicDrawUsage);
  const colorToAttr = new THREE.BufferAttribute(colorTo, 3);
  colorToAttr.setUsage(THREE.DynamicDrawUsage);
  const lumaFromAttr = new THREE.BufferAttribute(lumaFrom, 1);
  lumaFromAttr.setUsage(THREE.DynamicDrawUsage);
  const lumaToAttr = new THREE.BufferAttribute(lumaTo, 1);
  lumaToAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute('aColorFrom', colorFromAttr);
  geometry.setAttribute('aColorTo', colorToAttr);
  geometry.setAttribute('aLumaFrom', lumaFromAttr);
  geometry.setAttribute('aLumaTo', lumaToAttr);

  const applyTransitionPair = (fromIndex: number, toIndex: number) => {
    const fromPhoto = photos[fromIndex] ?? photos[0];
    const toPhoto = photos[toIndex] ?? photos[0];
    if (!fromPhoto || !toPhoto) return;

    colorFrom.set(fromPhoto.colors);
    colorTo.set(toPhoto.colors);
    lumaFrom.set(fromPhoto.luminance);
    lumaTo.set(toPhoto.luminance);

    colorFromAttr.needsUpdate = true;
    colorToAttr.needsUpdate = true;
    lumaFromAttr.needsUpdate = true;
    lumaToAttr.needsUpdate = true;
  };

  applyTransitionPair(0, 0);

  const dispose = () => {
    geometry.dispose();
    for (const p of photos) {
      p.texture.dispose();
    }
  };

  return {
    geometry,
    particleCount,
    cols,
    rows,
    width,
    height,
    photos,
    applyTransitionPair,
    dispose,
  };
}
