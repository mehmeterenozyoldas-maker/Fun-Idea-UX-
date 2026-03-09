import React, { useState, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, OrbitControls, ContactShadows, Sparkles } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import * as THREE from 'three';
import { Sink } from './Sink';
import { Phone } from './Phone';
import { Water } from './Water';
import { Tap } from './Tap';
import { RunningWater } from './RunningWater';
import { Wall } from './Wall';
import { Cabinet } from './Cabinet';
import { Mirror } from './Mirror';
import { Accessories } from './Accessories';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useHandTracking } from '../hooks/useHandTracking';

function HandController({ onPhoneMove, onTapInteract }: { onPhoneMove: (pos: THREE.Vector3, norm: THREE.Vector3, dragging: boolean) => void, onTapInteract: () => void }) {
  const handData = useHandTracking();
  const { camera, raycaster, scene } = useThree();
  const [isDragging, setIsDragging] = useState(false);
  const cursorRef = useRef<THREE.Mesh>(null);
  const lastHitRef = useRef<{ point: THREE.Vector3, normal: THREE.Vector3 } | null>(null);

  useFrame(() => {
    if (!handData) {
      if (cursorRef.current) cursorRef.current.visible = false;
      if (isDragging) {
        setIsDragging(false);
        if (lastHitRef.current) {
          onPhoneMove(lastHitRef.current.point, lastHitRef.current.normal, false);
        }
      }
      return;
    }

    if (cursorRef.current) {
      cursorRef.current.visible = true;
      const nx = (handData.x - 0.5) * 2;
      const ny = -(handData.y - 0.5) * 2;

      raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
      
      const cursorDist = 10;
      cursorRef.current.position.copy(camera.position).add(raycaster.ray.direction.clone().multiplyScalar(cursorDist));
      
      (cursorRef.current.material as THREE.MeshBasicMaterial).color.setHex(handData.isPinching ? 0x10b981 : 0xffffff);
      const scale = handData.isPinching ? 0.8 : 1.2;
      cursorRef.current.scale.setScalar(scale);

      if (handData.isPinching) {
        const intersects = raycaster.intersectObjects(scene.children, true);
        
        if (!isDragging) {
          // Check for tap interaction only when pinch just starts
          const tapHit = intersects.find(i => {
            let obj: THREE.Object3D | null = i.object;
            while (obj) {
              if (obj.name === 'tapMesh') return true;
              obj = obj.parent;
            }
            return false;
          });
          
          if (tapHit) {
            onTapInteract();
            // We set isDragging to true so we don't repeatedly trigger tap interact
            setIsDragging(true);
            return;
          }
        }

        setIsDragging(true);
        const hit = intersects.find(i => i.object.name === 'sinkMesh');
        
        if (hit) {
          const distFromCenter = Math.sqrt(hit.point.x * hit.point.x + hit.point.z * hit.point.z);
          if (hit.point.y > -5.5 && distFromCenter < 10.5) {
            let worldNormal = new THREE.Vector3(0, 1, 0);

            // Calculate analytical normal matching Sink.tsx logic
            // Bowl equation: y = 0.05 * (x^2 + z^2) - 5
            // Normal vector (-dy/dx, 1, -dy/dz) -> (-0.1x, 1, -0.1z)
            if (distFromCenter <= 10) {
              const nx = -0.1 * hit.point.x;
              const nz = -0.1 * hit.point.z;
              worldNormal.set(nx, 1, nz).normalize();
            } else {
              // On the rim (flat)
              worldNormal.set(0, 1, 0);
            }

            lastHitRef.current = { point: hit.point.clone(), normal: worldNormal.clone() };
            onPhoneMove(hit.point, worldNormal, true);
          }
        }
      } else {
        if (isDragging) {
          setIsDragging(false);
          if (lastHitRef.current) {
            onPhoneMove(lastHitRef.current.point, lastHitRef.current.normal, false);
          }
        }
      }
    }
  });

  return (
    <mesh ref={cursorRef} visible={false}>
      <sphereGeometry args={[0.3, 16, 16]} />
      <meshBasicMaterial color="white" transparent opacity={0.8} />
    </mesh>
  );
}

function WaterManager({
  waterLevelRef, isWaterRunning, setIsWaterRunning, isDraining, setIsDraining,
  phonePos, updateAcoustics, isPlaying, togglePlay, sinkDepth, lastAcousticsRef
}: {
  waterLevelRef: React.MutableRefObject<number>,
  isWaterRunning: boolean,
  setIsWaterRunning: (v: boolean) => void,
  isDraining: boolean,
  setIsDraining: (v: boolean) => void,
  phonePos: THREE.Vector3,
  updateAcoustics: (nd: number, ny: number, submersion?: number) => void,
  isPlaying: boolean,
  togglePlay: () => void,
  sinkDepth: number,
  lastAcousticsRef: React.MutableRefObject<{ nd: number, ny: number }>
}) {
  useFrame((state, delta) => {
    let changed = false;
    const maxLevel = sinkDepth - 0.5;

    if (isWaterRunning && waterLevelRef.current < maxLevel) {
      waterLevelRef.current += delta * 0.015; // 5 mins to fill (approx 300s)
      changed = true;
      if (waterLevelRef.current >= maxLevel) {
        waterLevelRef.current = maxLevel;
        setIsWaterRunning(false);
      }
    } else if (isDraining && waterLevelRef.current > 0) {
      waterLevelRef.current -= delta * 2.0; // Drain fast
      changed = true;
      if (waterLevelRef.current <= 0) {
        waterLevelRef.current = 0;
        setIsDraining(false);
      }
    }

    if (changed) {
      // Calculate submersion
      const waterY = -sinkDepth + waterLevelRef.current;
      const phoneY = phonePos.y;
      // Phone visual position is offset by ~0.2 units from the surface (phonePos)
      // Phone thickness is 0.3. Bottom is at phonePos.y + 0.2 - 0.15 = phonePos.y + 0.05
      // Top is at phonePos.y + 0.2 + 0.15 = phonePos.y + 0.35
      // Submersion 0 to 1 range
      const submersion = Math.max(0, Math.min(1, (waterY - (phoneY + 0.05)) / 0.3));

      // Re-apply acoustics with new submersion
      if (lastAcousticsRef.current) {
        updateAcoustics(lastAcousticsRef.current.nd, lastAcousticsRef.current.ny, submersion);
      }

      // Stop playing if phone becomes fully submerged
      if (submersion >= 1 && isPlaying) {
        togglePlay();
      }
    }
  });
  return null;
}

export function AcousticSink() {
  const { isReady, isPlaying, togglePlay, updateAcoustics, updateSlideSound, getAnalyserData, initAudio } = useAudioEngine();
  
  const [phonePos, setPhonePos] = useState(new THREE.Vector3(0, -4, 0));
  const [phoneNormal, setPhoneNormal] = useState(new THREE.Vector3(0, 1, 0));
  const [isDragging, setIsDragging] = useState(false);
  const lastPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, -4, 0));
  const lastTimeRef = useRef<number>(performance.now());
  const lastAcousticsRef = useRef({ nd: 0, ny: 0 });

  const [isWaterRunning, setIsWaterRunning] = useState(false);
  const [isDraining, setIsDraining] = useState(false);
  const waterLevelRef = useRef(0);

  const sinkRadius = 10;
  const sinkDepth = 5;

  // Handle phone movement and update audio engine
  const handlePhoneMove = (position: THREE.Vector3, normal: THREE.Vector3, dragging: boolean) => {
    setPhonePos(position.clone());
    setPhoneNormal(normal.clone());
    setIsDragging(dragging);

    if (isReady) {
      const waterY = -sinkDepth + waterLevelRef.current;
      const submersion = Math.max(0, Math.min(1, (waterY - position.y + 0.1) / 0.3));

      // Calculate speed
      const now = performance.now();
      const dt = (now - lastTimeRef.current) / 1000; // seconds
      if (dt > 0) {
        const dist = position.distanceTo(lastPosRef.current);
        const speed = dist / dt;
        updateSlideSound(speed, submersion);
      }
      lastPosRef.current.copy(position);
      lastTimeRef.current = now;

      // Calculate distance to sweet spot (0, -sinkDepth, 0)
      const sweetSpot = new THREE.Vector3(0, -sinkDepth, 0);
      const distance = position.distanceTo(sweetSpot);
      
      // Max possible distance is from bottom to rim edge (approx sqrt(radius^2 + depth^2))
      const maxDistance = Math.sqrt(sinkRadius * sinkRadius + sinkDepth * sinkDepth);
      
      // Normalized distance (0 at sweet spot, 1 at edge)
      const nd = Math.min(distance / maxDistance, 1.0);

      // Normalized depth (0 at bottom, 1 at top)
      // position.y goes from -sinkDepth to 0
      const ny = Math.max(0, Math.min((position.y + sinkDepth) / sinkDepth, 1.0));

      lastAcousticsRef.current = { nd, ny };

      updateAcoustics(nd, ny, submersion);

      // Stop playing if phone is dragged fully underwater
      if (submersion >= 1 && isPlaying) {
        togglePlay();
      }
    }
  };

  // Initialize audio on first interaction if not ready
  useEffect(() => {
    const handleInteraction = () => {
      if (!isReady) {
        initAudio();
      }
    };
    window.addEventListener('pointerdown', handleInteraction, { once: true });
    return () => window.removeEventListener('pointerdown', handleInteraction);
  }, [isReady, initAudio]);

  return (
    <div className="w-full h-screen bg-zinc-950 overflow-hidden relative">
      {/* Overlay UI */}
      {!isReady && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm pointer-events-none">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-white mb-4 tracking-tight">Acoustic Sink</h1>
            <p className="text-zinc-400 font-mono">Click anywhere to initialize audio engine</p>
          </div>
        </div>
      )}

      {isReady && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-50 flex gap-4">
          <button 
            onClick={() => setIsWaterRunning(!isWaterRunning)} 
            className="px-6 py-3 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 rounded-full text-white font-medium transition-all"
          >
            {isWaterRunning ? 'Close Faucet' : 'Open Faucet'}
          </button>
          <button 
            onClick={() => setIsDraining(true)} 
            disabled={isDraining || waterLevelRef.current === 0} 
            className="px-6 py-3 bg-rose-500/20 hover:bg-rose-500/40 backdrop-blur-md border border-rose-500/50 rounded-full text-rose-200 font-medium transition-all disabled:opacity-50"
          >
            Drain Sink
          </button>
        </div>
      )}

      <Canvas shadows="soft" camera={{ position: [0, 8, 15], fov: 45 }}>

        <color attach="background" args={['#09090b']} />
        <fog attach="fog" args={['#09090b', 10, 40]} />

        {/* Cinematic Lighting - Moody */}
        <ambientLight intensity={0.2} />
        
        {/* Neon Sign Light (RectAreaLight) */}
        <rectAreaLight
          width={15}
          height={5}
          color="#f43f5e" // Rose/Neon Pink
          intensity={40}
          position={[-10, 10, -10]}
          lookAt={[0, 0, 0]}
        />
        
        {/* Cool moonlight from window */}
        <directionalLight
          castShadow
          position={[10, 20, 10]}
          intensity={1.5}
          color="#bae6fd" // Light Blue
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={0.5}
          shadow-camera-far={50}
          shadow-camera-left={-15}
          shadow-camera-right={15}
          shadow-camera-top={15}
          shadow-camera-bottom={-15}
          shadow-bias={-0.0001}
        />

        {/* Phone Rim Light to make it pop */}
        <spotLight 
          position={[0, 5, 5]} 
          angle={0.3} 
          penumbra={0.5} 
          intensity={2.0} 
          color="#ffffff" 
          castShadow 
        />

        {/* Subtle fill light */}
        <pointLight position={[0, 2, 0]} intensity={0.5} color="#ffffff" distance={20} />

        {/* Environment Map for reflections */}
        <Environment preset="city" environmentIntensity={0.6} />

        <HandController onPhoneMove={handlePhoneMove} onTapInteract={() => setIsWaterRunning(prev => !prev)} />

        <WaterManager 
          waterLevelRef={waterLevelRef}
          isWaterRunning={isWaterRunning}
          setIsWaterRunning={setIsWaterRunning}
          isDraining={isDraining}
          setIsDraining={setIsDraining}
          phonePos={phonePos}
          updateAcoustics={updateAcoustics}
          isPlaying={isPlaying}
          togglePlay={togglePlay}
          sinkDepth={sinkDepth}
          lastAcousticsRef={lastAcousticsRef}
        />

        <group position={[0, 0, 0]}>
          <Wall />
          <Cabinet />
          <Mirror />
          <Accessories />
          
          <Sink onPhoneMove={handlePhoneMove} />
          <Tap isWaterRunning={isWaterRunning} onClick={() => setIsWaterRunning(!isWaterRunning)} />
          <RunningWater isPlaying={isPlaying} sinkDepth={sinkDepth} isWaterRunning={isWaterRunning} waterLevelRef={waterLevelRef} />
          
          <Phone 
            position={phonePos} 
            normal={phoneNormal} 
            isPlaying={isPlaying}
            isDragging={isDragging}
            onTogglePlay={togglePlay}
            getAnalyserData={getAnalyserData}
          />

          <Water getAnalyserData={getAnalyserData} depth={sinkDepth} waterLevelRef={waterLevelRef} />

          {/* Dust particles in the light beam */}
          <Sparkles count={100} scale={15} size={2} speed={0.2} opacity={0.1} color="#38bdf8" />
        </group>

        <ContactShadows position={[0, -sinkDepth - 1.1, 0]} opacity={0.5} scale={30} blur={2} far={10} />

        <OrbitControls 
          enablePan={false} 
          minPolarAngle={0} 
          maxPolarAngle={Math.PI / 2 - 0.1} 
          minDistance={5} 
          maxDistance={30} 
          target={[0, -2, 0]}
        />

        <EffectComposer disableNormalPass>
          <Bloom luminanceThreshold={0.5} mipmapBlur intensity={1.5} />
          <Noise opacity={0.02} />
          <Vignette eskil={false} offset={0.1} darkness={0.6} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
