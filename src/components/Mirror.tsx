import React from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';

export function Mirror() {
  return (
    <group position={[0, 8, -11.5]}>
      {/* Mirror Surface */}
      <mesh receiveShadow castShadow>
        <circleGeometry args={[6, 64]} />
        <MeshReflectorMaterial
          blur={[0, 0]}
          resolution={1024}
          mixBlur={0}
          mixStrength={1}
          roughness={0}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#888888"
          metalness={1}
          mirror={1}
        />
      </mesh>
      {/* LED Backlight Glow */}
      <mesh position={[0, 0, -0.2]}>
        <circleGeometry args={[6.3, 64]} />
        <meshStandardMaterial color="#000000" emissive="#ffeedd" emissiveIntensity={2} toneMapped={false} />
      </mesh>
    </group>
  );
}
