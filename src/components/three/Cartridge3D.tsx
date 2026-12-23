'use client';

import React from 'react';

interface Cartridge3DProps {
  variant: '9mm' | '357' | '12ga';
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

export function Cartridge3D({
  variant,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: Cartridge3DProps) {
  if (variant === '12ga') {
    return (
      <group position={position} rotation={rotation} scale={scale}>
        {/* Brass rimmed base */}
        <mesh position={[-0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.044, 0.044, 0.045, 16]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.24} />
        </mesh>
        <mesh position={[-0.105, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.048, 0.048, 0.008, 16]} />
          <meshStandardMaterial color="#c89a3e" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Crimson ribbed hull */}
        <mesh position={[0.025, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.042, 0.042, 0.17, 16]} />
          <meshStandardMaterial color="#b32d24" metalness={0.12} roughness={0.48} />
        </mesh>
        {/* Crimp tip */}
        <mesh position={[0.112, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.036, 0.042, 0.014, 12]} />
          <meshStandardMaterial color="#8f221b" metalness={0.1} roughness={0.55} />
        </mesh>
      </group>
    );
  }

  if (variant === '357') {
    return (
      <group position={position} rotation={rotation} scale={scale}>
        {/* Rimmed brass case */}
        <mesh position={[-0.065, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.031, 0.031, 0.007, 14]} />
          <meshStandardMaterial color="#c89a3e" metalness={0.92} roughness={0.22} />
        </mesh>
        <mesh position={[-0.01, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.027, 0.027, 0.11, 14]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.24} />
        </mesh>
        {/* Copper-jacketed flat-nose */}
        <mesh position={[0.065, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.019, 0.025, 0.045, 14]} />
          <meshStandardMaterial color="#b86b3a" metalness={0.88} roughness={0.25} />
        </mesh>
      </group>
    );
  }

  // 9mm Luger
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Brass case */}
      <mesh position={[-0.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.024, 0.024, 0.095, 14]} />
        <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.24} />
      </mesh>
      {/* Extractor groove */}
      <mesh position={[-0.062, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.021, 0.021, 0.01, 14]} />
        <meshStandardMaterial color="#b08738" metalness={0.9} roughness={0.28} />
      </mesh>
      {/* Copper ogive */}
      <mesh position={[0.048, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <sphereGeometry args={[0.0225, 14, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#b86b3a" metalness={0.88} roughness={0.26} />
      </mesh>
    </group>
  );
}
