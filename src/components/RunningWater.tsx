import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';
import * as THREE from 'three';

interface RunningWaterProps {
  isPlaying: boolean;
  sinkDepth: number;
  isWaterRunning: boolean;
  waterLevelRef: React.MutableRefObject<number>;
}

export function RunningWater({ isPlaying, sinkDepth, isWaterRunning, waterLevelRef }: RunningWaterProps) {
  const waterMaterialRef = useRef<any>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const splashRef = useRef<THREE.Points>(null);
  const streamMeshRef = useRef<THREE.Mesh>(null);

  // Water stream position (from the tap nozzle down to the sink bottom)
  // Tap nozzle is at [0, 5.5, -6] in world space (Tap is at [0,0,-10.5], nozzle is at z=4.5 relative to tap -> -10.5 + 4.5 = -6)
  const startY = 5.0;
  const baseEndY = -sinkDepth + 0.1;

  // Particle system for the falling water
  const particleCount = 200;
  const [positions, velocities] = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    const vel = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.4;
      pos[i * 3 + 1] = startY - Math.random() * (startY - baseEndY);
      pos[i * 3 + 2] = -6 + (Math.random() - 0.5) * 0.4;
      
      vel[i * 3] = (Math.random() - 0.5) * 0.05;
      vel[i * 3 + 1] = -0.2 - Math.random() * 0.2; // Falling speed
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
    }
    return [pos, vel];
  }, [baseEndY, startY]);

  // Splash particles at the bottom
  const splashCount = 150;
  const [splashPositions, splashVelocities] = useMemo(() => {
    const pos = new Float32Array(splashCount * 3);
    const vel = new Float32Array(splashCount * 3);
    for (let i = 0; i < splashCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.5;
      pos[i * 3 + 1] = baseEndY;
      pos[i * 3 + 2] = -6 + (Math.random() - 0.5) * 0.5;
      
      // Outward and upward velocity
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 0.15 + 0.05;
      vel[i * 3] = Math.cos(angle) * speed;
      vel[i * 3 + 1] = Math.random() * 0.2 + 0.1; // Bouncing up
      vel[i * 3 + 2] = Math.sin(angle) * speed;
    }
    return [pos, vel];
  }, [baseEndY]);

  // Original vertices for stream wobble
  const streamGeoRef = useRef<THREE.CylinderGeometry>(null);
  const streamOrigPositions = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.15, 0.05, 1, 16, 16);
    return geo.attributes.position.clone();
  }, []);

  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();
    const currentWaterY = baseEndY + waterLevelRef.current;
    const currentHeight = startY - currentWaterY;
    const currentCenterY = startY - currentHeight / 2;

    if (streamMeshRef.current && streamGeoRef.current) {
      streamMeshRef.current.scale.y = currentHeight;
      streamMeshRef.current.position.y = currentCenterY;

      // Wobble the stream vertices to look like turbulent flowing water
      const positions = streamGeoRef.current.attributes.position;
      const origPositions = streamOrigPositions.array;
      
      for (let i = 0; i < positions.count; i++) {
        const x = origPositions[i * 3];
        const y = origPositions[i * 3 + 1];
        const z = origPositions[i * 3 + 2];
        
        // Add high-frequency noise based on Y position and time
        const wobbleX = Math.sin(y * 20 - time * 30) * 0.02;
        const wobbleZ = Math.cos(y * 25 - time * 35) * 0.02;
        
        positions.setX(i, x + wobbleX);
        positions.setZ(i, z + wobbleZ);
      }
      positions.needsUpdate = true;
      streamGeoRef.current.computeVertexNormals();
    }

    // Animate the main water stream
    if (waterMaterialRef.current) {
      // Make the water pulse slightly to the music if playing
      const pulse = isPlaying ? Math.sin(time * 10) * 0.05 : 0;
      waterMaterialRef.current.transmission = 0.95 + pulse;
      waterMaterialRef.current.opacity = isWaterRunning ? 0.9 : 0.0;
    }

    // Animate falling particles
    if (particlesRef.current && isWaterRunning) {
      const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        positions[i * 3 + 1] += velocities[i * 3 + 1]; // Fall down
        
        // Reset if it hits the bottom
        if (positions[i * 3 + 1] < currentWaterY) {
          positions[i * 3] = (Math.random() - 0.5) * 0.2;
          positions[i * 3 + 1] = startY;
          positions[i * 3 + 2] = -6 + (Math.random() - 0.5) * 0.2;
        }
      }
      particlesRef.current.geometry.attributes.position.needsUpdate = true;
    }

    // Animate splash particles
    if (splashRef.current && isWaterRunning) {
      const positions = splashRef.current.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < splashCount; i++) {
        positions[i * 3] += splashVelocities[i * 3];
        positions[i * 3 + 1] += splashVelocities[i * 3 + 1];
        positions[i * 3 + 2] += splashVelocities[i * 3 + 2];
        
        splashVelocities[i * 3 + 1] -= 0.015; // Gravity
        
        // Reset if it falls back down
        if (positions[i * 3 + 1] < currentWaterY) {
          positions[i * 3] = (Math.random() - 0.5) * 0.2;
          positions[i * 3 + 1] = currentWaterY;
          positions[i * 3 + 2] = -6 + (Math.random() - 0.5) * 0.2;
          
          const angle = Math.random() * Math.PI * 2;
          const speed = Math.random() * 0.15 + 0.05;
          splashVelocities[i * 3] = Math.cos(angle) * speed;
          splashVelocities[i * 3 + 1] = Math.random() * 0.2 + 0.1;
          splashVelocities[i * 3 + 2] = Math.sin(angle) * speed;
        }
      }
      splashRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Main Water Stream */}
      <mesh ref={streamMeshRef} position={[0, 0, -6]} castShadow receiveShadow visible={isWaterRunning}>
        <cylinderGeometry ref={streamGeoRef} args={[0.15, 0.05, 1, 16, 16]} />
        <MeshTransmissionMaterial
          ref={waterMaterialRef}
          color="#e0f2fe"
          transmission={0.98}
          opacity={isWaterRunning ? 0.9 : 0.0}
          transparent
          metalness={0.05}
          roughness={0.05}
          ior={1.333}
          thickness={0.2}
          envMapIntensity={2.5}
          clearcoat={1.0}
          chromaticAberration={0.05}
          anisotropy={0.1}
          distortion={0.5}
          distortionScale={0.5}
          temporalDistortion={0.1}
        />
      </mesh>

      {/* Falling Particles */}
      <points ref={particlesRef} visible={isWaterRunning}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particleCount}
            array={positions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.1}
          color="#ffffff"
          transparent
          opacity={0.6}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Splash Particles */}
      <points ref={splashRef} visible={isWaterRunning}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={splashCount}
            array={splashPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.08}
          color="#ffffff"
          transparent
          opacity={0.8}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
