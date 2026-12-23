'use client';

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeEvent } from '@react-three/fiber';

export interface ModelInteractionProps {
  selectedComponentId: string | null;
  hoveredComponentId: string | null;
  isolatedComponentId: string | null;
  exploded: boolean;
  onSelectComponent: (id: string) => void;
  onHoverComponent: (id: string | null) => void;
}

interface InteractivePartProps {
  id: string;
  interaction: ModelInteractionProps;
  position?: [number, number, number];
  rotation?: [number, number, number];
  children: React.ReactNode;
}

export function InteractivePart({
  id,
  interaction,
  position,
  rotation,
  children,
}: InteractivePartProps) {
  const { isolatedComponentId, onSelectComponent, onHoverComponent } =
    interaction;

  const isVisible = !isolatedComponentId || isolatedComponentId === id;

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHoverComponent(id);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    onHoverComponent(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelectComponent(id);
  };

  if (!isVisible) return null;

  return (
    <group
      name={`part-${id}`}
      position={position}
      rotation={rotation}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {children}
    </group>
  );
}

export function useHighlightEmissive(
  id: string,
  interaction: ModelInteractionProps
): { emissive: THREE.Color; emissiveIntensity: number } {
  const isSelected = interaction.selectedComponentId === id;
  const isHovered = interaction.hoveredComponentId === id;

  return useMemo(() => {
    if (isSelected) {
      return {
        emissive: new THREE.Color('#f97316'),
        emissiveIntensity: 0.24,
      };
    }
    if (isHovered) {
      return {
        emissive: new THREE.Color('#fb923c'),
        emissiveIntensity: 0.14,
      };
    }
    return {
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    };
  }, [isSelected, isHovered]);
}
