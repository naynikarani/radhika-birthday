import type { MemoryItem } from '../../data/memories';
import { FloatingPhoto } from './FloatingPhoto';

interface MemoryUniverseProps {
  memories: readonly MemoryItem[];
  baseY: number;
  selectedId: string | null;
  onSelectMemory: (memory: MemoryItem) => void;
}

export function MemoryUniverse({
  memories,
  baseY,
  selectedId,
  onSelectMemory,
}: MemoryUniverseProps) {
  return (
    <group>
      {/* Distant pearlescent celestial halo completely behind the portraits */}
      <mesh position={[0, baseY - 0.1, -6.5]} rotation={[Math.PI / 2.25, 0.06, 0]}>
        <torusGeometry args={[4.2, 0.022, 12, 120]} />
        <meshPhysicalMaterial
          color="#f6dce8"
          emissive="#c9b9f1"
          emissiveIntensity={0.45}
          iridescence={1}
          transparent
          opacity={0.38}
        />
      </mesh>

      {memories.map((memory) => (
        <FloatingPhoto
          key={memory.id}
          memory={memory}
          baseY={baseY}
          isSelected={selectedId === memory.id}
          onSelect={onSelectMemory}
        />
      ))}
    </group>
  );
}
