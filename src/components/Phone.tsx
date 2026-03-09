import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';

interface PhoneProps {
  position: THREE.Vector3;
  normal: THREE.Vector3;
  isPlaying: boolean;
  isDragging: boolean;
  onTogglePlay: () => void;
  getAnalyserData: () => Uint8Array;
}

export function Phone({ position, normal, isPlaying, isDragging, onTogglePlay, getAnalyserData }: PhoneProps) {
  const groupRef = useRef<THREE.Group>(null);
  const screenMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const visualizerRef = useRef<THREE.Group>(null);
  const holoRef = useRef<THREE.Mesh>(null);

  // Realistic iPhone 15 Pro dimensions
  const width = 3.5;
  const height = 7.3;
  const depth = 0.4;

  // Circular 3D Visualizer bars
  const numBars = 64;
  const radius = 1.1; // Just outside the album art
  
  const barGeometry = useMemo(() => {
    const geo = new THREE.BoxGeometry(0.03, 0.03, 1);
    geo.translate(0, 0, 0.5); // Translate so base is at Z=0
    return geo;
  }, []);

  const bars = useMemo(() => {
    return Array.from({ length: numBars }).map((_, i) => {
      const angle = (i / numBars) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      return (
        <mesh key={i} position={[x, y, 0]} rotation={[0, 0, angle]} geometry={barGeometry}>
          <meshPhysicalMaterial color="#10b981" emissive="#10b981" emissiveIntensity={2} toneMapped={false} />
        </mesh>
      );
    });
  }, [barGeometry]);

  // Smoothly interpolate position and rotation
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const time = state.clock.getElapsedTime();

    // Calculate target position
    const targetPos = position.clone();
    const surfaceOffset = 0.65; 
    targetPos.add(normal.clone().multiplyScalar(surfaceOffset));

    if (isDragging) {
      targetPos.add(normal.clone().multiplyScalar(1.5));
    }

    groupRef.current.position.lerp(targetPos, 0.1);

    // Calculate target quaternion
    const targetQuaternion = new THREE.Quaternion();
    const up = normal.clone().normalize();
    const toCenter = new THREE.Vector3(0, position.y, 0).sub(position).normalize();
    
    if (toCenter.lengthSq() < 0.001) {
      toCenter.set(0, 0, -1);
    }

    const projectedForward = toCenter.sub(up.clone().multiplyScalar(toCenter.dot(up))).normalize();
    const right = new THREE.Vector3().crossVectors(up, projectedForward).normalize();
    const trueForward = new THREE.Vector3().crossVectors(right, up).normalize();

    const matrix = new THREE.Matrix4();
    matrix.makeBasis(right, up, trueForward);
    targetQuaternion.setFromRotationMatrix(matrix);

    if (isDragging) {
      const tilt = new THREE.Quaternion().setFromAxisAngle(right, Math.PI / 12);
      targetQuaternion.multiply(tilt);
    }

    groupRef.current.quaternion.slerp(targetQuaternion, 0.1);

    // Animate screen glow and visualizer
    if (isPlaying) {
      const data = getAnalyserData();
      
      if (screenMaterialRef.current) {
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const intensity = 0.2 + (avg / 255.0) * 0.3;
        screenMaterialRef.current.color.setHSL(0.45, 0.8, intensity); // Subtle emerald glow
      }

      if (visualizerRef.current) {
        visualizerRef.current.children.forEach((child, i) => {
          const dataIndex = Math.floor((i / numBars) * (data.length / 2));
          const value = data[dataIndex] / 255.0;
          
          // Scale out of the screen (Z)
          const scaleZ = Math.max(0.02, value * 1.5);
          child.scale.setZ(scaleZ);
          
          const hue = 0.4 + value * 0.15; // Emerald to Cyan
          const mat = (child as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
          mat.color.setHSL(hue, 1.0, 0.5);
          mat.emissive.setHSL(hue, 1.0, 0.5);
        });
      }

      if (holoRef.current) {
        holoRef.current.rotation.y = time * 0.5;
        const pulse = Math.sin(time * 5) * 0.02 + 0.05;
        (holoRef.current.material as THREE.MeshBasicMaterial).opacity = pulse;
      }
    } else {
      if (screenMaterialRef.current) {
        screenMaterialRef.current.color.setHex(0x050505);
      }
      if (visualizerRef.current) {
        visualizerRef.current.children.forEach((child) => {
          child.scale.setZ(0.02);
          const mat = (child as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
          mat.color.setHex(0x064e3b);
          mat.emissive.setHex(0x000000);
        });
      }
    }
  });

  return (
    <group ref={groupRef}>
      {/* Phone Body (Titanium/Glass) */}
      <RoundedBox args={[width, depth, height]} radius={0.15} smoothness={4} castShadow receiveShadow position={[0, depth/2, 0]}>
        <meshPhysicalMaterial
          color="#1a1a1a"
          metalness={0.9}
          roughness={0.2}
          clearcoat={1.0}
          clearcoatRoughness={0.1}
          envMapIntensity={2.0}
        />
      </RoundedBox>

      {/* Screen Base */}
      <RoundedBox args={[width - 0.2, 0.01, height - 0.2]} radius={0.1} smoothness={4} position={[0, depth + 0.005, 0]}>
        <meshBasicMaterial ref={screenMaterialRef} color="#050505" />
      </RoundedBox>

      {/* 3D Circular Audio Visualizer */}
      <group ref={visualizerRef} position={[0, depth + 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {bars}
      </group>

      {/* Holographic Projection Cone */}
      {isPlaying && (
        <mesh ref={holoRef} position={[0, depth + 0.6, 0]}>
          <cylinderGeometry args={[1.6, 1.1, 1.2, 32, 1, true]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.05} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* Camera Bump & Lenses */}
      <RoundedBox args={[1.2, 0.05, 1.2]} radius={0.2} smoothness={4} position={[-width/2 + 0.7, 0.0, -height/2 + 0.7]} castShadow>
        <meshPhysicalMaterial color="#111111" metalness={0.8} roughness={0.2} />
      </RoundedBox>
      <mesh position={[-width/2 + 0.45, -0.02, -height/2 + 0.45]} rotation={[Math.PI/2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.08, 32]} />
        <meshPhysicalMaterial color="#000000" metalness={1} roughness={0} clearcoat={1} />
      </mesh>
      <mesh position={[-width/2 + 0.95, -0.02, -height/2 + 0.45]} rotation={[Math.PI/2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.08, 32]} />
        <meshPhysicalMaterial color="#000000" metalness={1} roughness={0} clearcoat={1} />
      </mesh>
      <mesh position={[-width/2 + 0.45, -0.02, -height/2 + 0.95]} rotation={[Math.PI/2, 0, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.08, 32]} />
        <meshPhysicalMaterial color="#000000" metalness={1} roughness={0} clearcoat={1} />
      </mesh>
      <mesh position={[-width/2 + 0.95, -0.02, -height/2 + 0.95]} rotation={[Math.PI/2, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
        <meshPhysicalMaterial color="#ffffff" metalness={0.5} roughness={0.5} emissive="#ffffff" emissiveIntensity={0.2} />
      </mesh>

      {/* Futuristic XR Screen UI */}
      <Html
        transform
        position={[0, depth + 0.05, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={0.45}
        zIndexRange={[100, 0]}
      >
        <div 
          style={{ width: '330px', height: '710px' }}
          className="bg-black/80 rounded-[32px] overflow-hidden flex flex-col text-white pointer-events-none border border-white/10 shadow-2xl"
        >
          {/* Header */}
          <div className="flex justify-between items-center p-6 opacity-80">
            <div className="text-[10px] font-bold tracking-[0.2em] uppercase text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]">Spotify XR</div>
            <div className="flex gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-white/80"></div>
              <div className="w-1.5 h-1.5 rounded-full bg-white/80"></div>
              <div className="w-1.5 h-1.5 rounded-full bg-white/80"></div>
            </div>
          </div>

          {/* Album Art Area (Center) */}
          <div className="flex-1 flex items-center justify-center relative">
            <div className={`w-48 h-48 rounded-full border border-white/10 flex items-center justify-center relative ${isPlaying ? 'animate-[spin_20s_linear_infinite]' : ''}`}>
              {/* Glow */}
              <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-2xl"></div>
              {/* Record / Album */}
              <div className="w-full h-full rounded-full bg-gradient-to-br from-gray-900 to-black border border-white/20 shadow-2xl flex items-center justify-center overflow-hidden">
                {/* Center hole */}
                <div className="w-8 h-8 rounded-full bg-[#050505] border border-white/10 z-10 shadow-inner"></div>
                {/* Grooves */}
                <div className="absolute inset-0 rounded-full border border-white/5 scale-[0.85]"></div>
                <div className="absolute inset-0 rounded-full border border-white/5 scale-[0.70]"></div>
                <div className="absolute inset-0 rounded-full border border-white/5 scale-[0.55]"></div>
                <div className="absolute inset-0 rounded-full border border-white/5 scale-[0.40]"></div>
                {/* Fake album art gradient */}
                <div className="absolute inset-0 bg-gradient-to-tr from-emerald-600/40 to-transparent mix-blend-overlay"></div>
              </div>
            </div>
          </div>

          {/* Track Info */}
          <div className="px-6 pb-6 text-center">
            <h2 className="text-2xl font-bold mb-1 tracking-tight drop-shadow-md">Acoustic Sink</h2>
            <p className="text-emerald-400/80 text-sm font-medium tracking-widest uppercase drop-shadow-[0_0_5px_rgba(52,211,153,0.5)]">Spatial Engine</p>
          </div>

          {/* Controls */}
          <div className="px-6 pb-10 flex flex-col gap-8">
            {/* Progress */}
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-medium text-white/50">0:00</span>
              <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden relative">
                <div className="absolute top-0 left-0 h-full bg-emerald-400 w-1/3 shadow-[0_0_10px_rgba(52,211,153,0.8)]"></div>
              </div>
              <span className="text-[10px] font-medium text-white/50">-3:14</span>
            </div>
            
            {/* Buttons */}
            <div className="flex justify-between items-center px-2 pointer-events-auto">
              <button className="text-white/50 hover:text-white transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 20L9 12l10-8v16z"/><path d="M5 19V5"/></svg>
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); onTogglePlay(); }}
                className="w-16 h-16 rounded-full bg-emerald-400 text-black flex items-center justify-center hover:scale-105 transition-transform shadow-[0_0_30px_rgba(52,211,153,0.4)] cursor-pointer"
              >
                {isPlaying ? (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
                ) : (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="ml-1"><path d="M5 3l14 9-14 9V3z"/></svg>
                )}
              </button>
              <button className="text-white/50 hover:text-white transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 4l10 8-10 8V4z"/><path d="M19 5v14"/></svg>
              </button>
            </div>
          </div>
        </div>
      </Html>
    </group>
  );
}
