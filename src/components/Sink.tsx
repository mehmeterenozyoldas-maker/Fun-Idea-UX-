import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useCursor } from '@react-three/drei';

interface SinkProps {
  onPhoneMove: (position: THREE.Vector3, normal: THREE.Vector3, isDragging: boolean) => void;
}

export function Sink({ onPhoneMove }: SinkProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { camera, raycaster, pointer } = useThree();

  useCursor(hovered, dragging ? 'grabbing' : 'grab', 'auto');

  // Generate Parabolic Bowl Geometry
  const geometry = useMemo(() => {
    const points = [];
    const radius = 10;
    const depth = 5;
    const segments = 64;

    // y = a * x^2 - depth
    // 0 = a * radius^2 - depth => a = depth / radius^2
    const a = depth / (radius * radius);

    for (let i = 0; i <= segments; i++) {
      const x = (i / segments) * radius;
      const y = a * x * x - depth;
      points.push(new THREE.Vector2(x, y));
    }

    // Add a rim and outer wall for realism
    points.push(new THREE.Vector2(radius + 0.5, 0));
    points.push(new THREE.Vector2(radius + 0.5, -depth - 1));
    points.push(new THREE.Vector2(0, -depth - 1));

    return new THREE.LatheGeometry(points, 128);
  }, []);

  const handlePointerDown = (e: any) => {
    e.stopPropagation();
    setDragging(true);
    updatePhonePosition(e, true);
  };

  const handlePointerUp = (e: any) => {
    setDragging(false);
    updatePhonePosition(e, false);
  };

  const handlePointerMove = (e: any) => {
    if (!dragging) return;
    e.stopPropagation();
    updatePhonePosition(e, true);
  };

  const updatePhonePosition = (e: any, isDragging: boolean) => {
    if (!meshRef.current) return;

    // e.point and e.face are provided by R3F's event system
    if (e.point) {
      const x = e.point.x;
      const z = e.point.z;
      const distFromCenter = Math.sqrt(x * x + z * z);
      
      // Check if we are within the sink bounds
      if (e.point.y > -5.5 && distFromCenter < 10.5) {
        let worldNormal = new THREE.Vector3(0, 1, 0);

        // Calculate analytical normal
        // Bowl equation: y = 0.05 * (x^2 + z^2) - 5
        // Normal vector (-dy/dx, 1, -dy/dz) -> (-0.1x, 1, -0.1z)
        if (distFromCenter <= 10) {
          const nx = -0.1 * x;
          const nz = -0.1 * z;
          worldNormal.set(nx, 1, nz).normalize();
        } else {
          // On the rim (flat)
          worldNormal.set(0, 1, 0);
        }

        onPhoneMove(e.point, worldNormal, isDragging);
      }
    }
  };

  return (
    <mesh
      name="sinkMesh"
      ref={meshRef}
      geometry={geometry}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => {
        setHovered(false);
        if (dragging) {
          setDragging(false);
          // We don't have the event here, so we just let the phone drop where it was
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={handlePointerMove}
      receiveShadow
      castShadow
    >
      <meshPhysicalMaterial
        color="#1a1a1a"
        metalness={0.3}
        roughness={0.15}
        clearcoat={0.8}
        clearcoatRoughness={0.1}
        ior={1.5} // Porcelain/Ceramic IOR
        transmission={0.0}
        reflectivity={0.8}
        envMapIntensity={1.5}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
