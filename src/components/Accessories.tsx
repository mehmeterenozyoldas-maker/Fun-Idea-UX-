import React from 'react';

export function Accessories() {
  return (
    <group position={[12, -6, -4]}>
      {/* Soap Dispenser Bottle */}
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.8, 0.8, 3, 32]} />
        <meshPhysicalMaterial 
          color="#222222" 
          roughness={0.2} 
          metalness={0.8} 
          clearcoat={1} 
          clearcoatRoughness={0.1} 
        />
      </mesh>
      {/* Pump mechanism */}
      <mesh position={[0, 3.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.3, 0.4, 16]} />
        <meshStandardMaterial color="#cccccc" roughness={0.1} metalness={1} />
      </mesh>
      {/* Pump spout */}
      <mesh position={[-0.4, 3.3, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.08, 1, 16]} />
        <meshStandardMaterial color="#cccccc" roughness={0.1} metalness={1} />
      </mesh>
    </group>
  );
}
