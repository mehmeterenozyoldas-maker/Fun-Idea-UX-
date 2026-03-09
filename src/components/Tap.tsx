import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useCursor } from '@react-three/drei';
import * as THREE from 'three';

interface TapProps {
  isWaterRunning: boolean;
  onClick: () => void;
}

export function Tap({ isWaterRunning, onClick }: TapProps) {
  const [hovered, setHovered] = useState(false);
  useCursor(hovered, 'pointer', 'auto');
  const handleRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (handleRef.current) {
      // Rotate handle based on whether water is running
      const targetZ = isWaterRunning ? -Math.PI / 8 : -Math.PI / 4;
      handleRef.current.rotation.z = THREE.MathUtils.lerp(handleRef.current.rotation.z, targetZ, 0.1);
    }
  });

  const tapMaterial = (
    <meshPhysicalMaterial
      color="#222222"
      metalness={0.8}
      roughness={0.25}
      clearcoat={0.5}
      clearcoatRoughness={0.2}
    />
  );

  return (
    <group 
      name="tapMesh"
      position={[0, 0, -10.5]} 
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Base */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.8, 1, 1, 32]} />
        {tapMaterial}
      </mesh>

      {/* Vertical Pipe */}
      <mesh position={[0, 3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 5, 32]} />
        {tapMaterial}
      </mesh>

      {/* Curved joint */}
      <mesh position={[0, 5.5, 0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <torusGeometry args={[0.5, 0.5, 16, 32, Math.PI]} />
        {tapMaterial}
      </mesh>

      {/* Horizontal Pipe */}
      <mesh position={[0, 6, 2.5]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 4, 32]} />
        {tapMaterial}
      </mesh>

      {/* Downward Nozzle */}
      <mesh position={[0, 5.5, 4.5]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.3, 1, 32]} />
        {tapMaterial}
      </mesh>

      {/* Handle */}
      <group ref={handleRef} position={[1, 2.5, 0]} rotation={[0, 0, -Math.PI / 4]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.1, 0.1, 1.5, 16]} />
          {tapMaterial}
        </mesh>
        <mesh position={[0, 0.8, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.2, 16, 16]} />
          {tapMaterial}
        </mesh>
      </group>
    </group>
  );
}
