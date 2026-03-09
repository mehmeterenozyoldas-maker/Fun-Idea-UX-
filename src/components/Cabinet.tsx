import React from 'react';
import { RoundedBox } from '@react-three/drei';

export function Cabinet() {
  return (
    <group position={[0, -10, 0]}>
      {/* Main floating cabinet body */}
      <RoundedBox args={[30, 8, 24]} radius={0.2} smoothness={4} receiveShadow castShadow>
        <meshStandardMaterial color="#1a1a1a" roughness={0.8} metalness={0.2} />
      </RoundedBox>
      {/* Drawer line detail */}
      <mesh position={[0, 2, 12.01]}>
        <boxGeometry args={[29.8, 0.05, 0.1]} />
        <meshStandardMaterial color="#000000" roughness={1} />
      </mesh>
    </group>
  );
}
