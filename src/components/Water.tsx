import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';

interface WaterProps {
  getAnalyserData: () => Uint8Array;
  depth: number;
  waterLevelRef: React.MutableRefObject<number>;
}

export function Water({ getAnalyserData, depth, waterLevelRef }: WaterProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const geometryRef = useRef<THREE.CircleGeometry>(null);

  // Store original vertices for displacement
  const originalPositions = useMemo(() => {
    const geo = new THREE.CircleGeometry(2, 128); // High segment count for smooth ripples
    return geo.attributes.position.clone();
  }, []);

  useFrame((state, delta) => {
    if (!meshRef.current || !materialRef.current || !geometryRef.current) return;

    const time = state.clock.getElapsedTime();
    const baseWaterY = -depth + 0.1 + waterLevelRef.current;
    
    // Scale radius based on depth (sink is curved)
    const normalizedHeight = waterLevelRef.current / depth;
    const currentRadius = 2 + (10 - 2) * Math.pow(normalizedHeight, 0.5);
    
    const data = getAnalyserData();
    let normalizedBass = 0;
    if (data.length > 0) {
      let sum = 0;
      for (let i = 0; i < 10; i++) {
        sum += data[i];
      }
      normalizedBass = (sum / 10) / 255.0;
    }
    
    const scale = currentRadius / 2;
    meshRef.current.scale.set(scale, scale, 1);
    meshRef.current.position.y = baseWaterY;

    // Volumetric depth effect based on water level
    materialRef.current.attenuationDistance = Math.max(0.1, waterLevelRef.current * 2.0);

    // Vertex displacement for ripples
    const positions = geometryRef.current.attributes.position;
    const origPositions = originalPositions.array;
    
    // Ripple parameters
    const rippleSpeed = 2.0 + normalizedBass * 5.0;
    const rippleFrequency = 5.0;
    const rippleAmplitude = 0.02 + normalizedBass * 0.08;

    for (let i = 0; i < positions.count; i++) {
      const x = origPositions[i * 3];
      const y = origPositions[i * 3 + 1]; // This is Z in world space because of rotation
      
      // Calculate distance from center (where the tap hits)
      // Tap hits at approx z = -6 relative to world, but water is centered at 0,0.
      // Wait, water is centered at 0,0. Tap hits at z = -6.
      // Let's make ripples originate from the tap hit point.
      // In local space (before scale), tap hit is at y = -6 / scale.
      const tapHitLocalY = -6 / scale;
      const distFromTap = Math.sqrt(x * x + Math.pow(y - tapHitLocalY, 2));
      
      // Calculate distance from center for general cymatics
      const distFromCenter = Math.sqrt(x * x + y * y);

      // Tap ripples
      const tapRipple = Math.sin(distFromTap * rippleFrequency * 3 - time * rippleSpeed * 2) * (0.01 / (distFromTap + 0.5));
      
      // Audio cymatic ripples (standing waves)
      const cymaticRipple = Math.sin(distFromCenter * rippleFrequency * 2) * Math.cos(time * rippleSpeed) * rippleAmplitude;

      // Apply displacement to Z (which becomes Y after rotation)
      positions.setZ(i, tapRipple + cymaticRipple);
    }
    
    positions.needsUpdate = true;
    geometryRef.current.computeVertexNormals(); // Recompute normals for realistic lighting/refraction
  });

  return (
    <mesh ref={meshRef} position={[0, -depth + 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry ref={geometryRef} args={[2, 128]} />
      <MeshTransmissionMaterial
        ref={materialRef as any}
        color="#ffffff"
        transmission={0.98} // Highly transparent
        opacity={1}
        metalness={0.05}
        roughness={0.02} // Very smooth for reflections
        ior={1.333} // Exact IOR of water
        thickness={depth} // Simulates volume
        attenuationColor="#0ea5e9" // Deep water color (cyan/blue)
        attenuationDistance={2.0} // How deep before color is fully reached
        envMapIntensity={2.5}
        clearcoat={1.0}
        clearcoatRoughness={0.05}
        transparent={true}
        chromaticAberration={0.05}
        anisotropy={0.1}
        distortion={0.5}
        distortionScale={0.5}
        temporalDistortion={0.1}
      />
    </mesh>
  );
}
