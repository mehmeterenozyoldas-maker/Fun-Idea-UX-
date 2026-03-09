import React from 'react';

export function Wall() {
  return (
    <mesh position={[0, 5, -12]} receiveShadow>
      <planeGeometry args={[50, 40]} />
      <meshStandardMaterial color="#111111" roughness={0.9} metalness={0.1} />
    </mesh>
  );
}
