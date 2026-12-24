'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { SHOTGUN_CONFIG } from './config';
import type { ShotImpact } from './impact';

function paint(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  draw(g, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Round glow: white-hot middle, orange rim. */
const glow = () =>
  paint(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255,255,245,1)');
    r.addColorStop(0.22, 'rgba(255,240,190,0.98)');
    r.addColorStop(0.45, 'rgba(255,186,84,0.75)');
    r.addColorStop(0.75, 'rgba(255,112,28,0.3)');
    r.addColorStop(1, 'rgba(255,80,10,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });

/** Uneven spikes of burning gas. */
const spikes = () =>
  paint(256, (g, s) => {
    const lengths = [0.98, 0.5, 0.78, 0.42, 0.9, 0.55, 0.7, 0.38, 0.86, 0.48, 0.66, 0.44];
    g.translate(s / 2, s / 2);
    // Many faint, ever narrower layers give each spike a soft edge
    for (let layer = 0; layer < 9; layer++) {
      const wide = 1 - layer / 9;
      lengths.forEach((l, i) => {
        const reach = ((l * s) / 2) * (0.55 + 0.45 * wide);
        const half = s * 0.085 * wide;
        const fill = g.createLinearGradient(0, 0, reach, 0);
        fill.addColorStop(0, 'rgba(255,248,215,0.34)');
        fill.addColorStop(0.35, 'rgba(255,206,110,0.24)');
        fill.addColorStop(0.7, 'rgba(255,130,40,0.1)');
        fill.addColorStop(1, 'rgba(255,90,20,0)');
        g.save();
        g.rotate(((i + (i % 3) * 0.16) / lengths.length) * Math.PI * 2);
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(0, -half);
        g.quadraticCurveTo(reach * 0.35, -half * 0.8, reach, 0);
        g.quadraticCurveTo(reach * 0.35, half * 0.8, 0, half);
        g.fill();
        g.restore();
      });
    }
  });

/** Soft lumpy puff. */
const puff = () =>
  paint(128, (g, s) => {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const d = (i / 16) * s * 0.25;
      const x = s / 2 + Math.cos(a) * d;
      const y = s / 2 + Math.sin(a) * d;
      const r = g.createRadialGradient(x, y, 0, x, y, s * 0.24);
      r.addColorStop(0, 'rgba(255,255,255,0.32)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    }
  });

interface BlastProps {
  impactRef: React.RefObject<ShotImpact>;
}

/** Flash and light at the muzzle; sits inside the gun, so it kicks with it. */
export function MuzzleFlash({ impactRef }: BlastProps) {
  const groupRef = useRef<THREE.Group>(null);
  const starRef = useRef<THREE.Sprite>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const tex = useMemo(() => ({ glow: glow(), spikes: spikes() }), []);
  useEffect(() => () => Object.values(tex).forEach((t) => t.dispose()), [tex]);

  useFrame(() => {
    const impact = impactRef.current;
    const now = performance.now();
    const flash = impact.flash(now);
    // Always in the scene: adding a light mid-shot would recompile every material and stutter
    if (lightRef.current)
      lightRef.current.intensity = impact.light(now) * SHOTGUN_CONFIG.impact.flash.gunLight;
    if (!groupRef.current) return;
    groupRef.current.visible = flash > 0;
    groupRef.current.scale.setScalar((0.55 + 0.45 * flash) * (0.88 + 0.24 * impact.variation));
    if (starRef.current) starRef.current.material.rotation = impact.variation * Math.PI * 2;
  });

  const size = SHOTGUN_CONFIG.impact.flash.size;
  const [mx, my] = SHOTGUN_CONFIG.points.muzzle;
  const shared = { transparent: true, depthWrite: false, toneMapped: false } as const;
  return (
    <>
      <pointLight ref={lightRef} position={[mx + 0.04, my + 0.03, 0]} color="#ffb347" intensity={0} distance={1.6} />
      <group ref={groupRef} position={[mx + 0.01, my, 0]} visible={false}>
        <sprite ref={starRef} renderOrder={3} position={[size * 0.07, 0, 0]} scale={size}>
          <spriteMaterial map={tex.spikes} {...shared} />
        </sprite>
        <sprite renderOrder={4} position={[size * 0.06, 0, 0]} scale={size * 0.62}>
          <spriteMaterial map={tex.glow} {...shared} />
        </sprite>
        {/* Tongue of flame along the barrel */}
        {[0, Math.PI / 2].map((turn) => (
          <mesh key={turn} renderOrder={3} position={[size * 0.42, 0, 0]} rotation={[turn, 0, 0]} scale={[size * 0.95, size * 0.32, 1]}>
            <planeGeometry />
            <meshBasicMaterial map={tex.glow} side={THREE.DoubleSide} {...shared} />
          </mesh>
        ))}
      </group>
    </>
  );
}

const PUFFS = 12;

/** Smoke that stays in the room where the shot was fired. */
export function MuzzleSmoke({ impactRef }: BlastProps) {
  const sprites = useRef<(THREE.Sprite | null)[]>([]);
  const puffs = useRef(
    Array.from({ length: PUFFS }, () => ({ age: Infinity, life: 1, size: 0, vel: new THREE.Vector3() }))
  );
  const seen = useRef(0);
  const next = useRef(0);
  const texture = useMemo(() => puff(), []);
  useEffect(() => () => texture.dispose(), [texture]);

  // Build shaders and textures now, so the first shot does not stall
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    gl.compile(scene, camera);
    scene.traverse((o) => {
      const map = (o as THREE.Sprite).material && ((o as THREE.Sprite).material as THREE.SpriteMaterial).map;
      if (map) gl.initTexture(map);
    });
  }, [gl, scene, camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const impact = impactRef.current;
    const c = SHOTGUN_CONFIG.impact.smoke;
    if (impact.shots !== seen.current) {
      seen.current = impact.shots;
      for (let i = 0; i < c.puffs; i++) {
        const index = next.current++ % PUFFS;
        const p = puffs.current[index];
        const sprite = sprites.current[index];
        if (!sprite) continue;
        const along = (i + 0.5) / c.puffs;
        p.age = 0;
        p.life = c.seconds * (0.7 + 0.5 * Math.random());
        p.size = c.size * (0.7 + 0.6 * Math.random());
        p.vel
          .copy(impact.forward)
          .multiplyScalar(c.speed * (0.4 + along))
          .add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(0.22));
        sprite.position.copy(impact.muzzle).addScaledVector(impact.forward, 0.04 + 0.16 * along);
        sprite.material.rotation = Math.random() * Math.PI * 2;
      }
    }
    puffs.current.forEach((p, i) => {
      const sprite = sprites.current[i];
      if (!sprite) return;
      p.age += dt;
      const t = p.age / p.life;
      sprite.visible = t < 1;
      if (t >= 1) return;
      // Air stops the burst quickly, then the smoke drifts up
      p.vel.multiplyScalar(Math.exp(-dt / 0.16));
      sprite.position.addScaledVector(p.vel, dt);
      sprite.position.y += c.rise * dt;
      sprite.scale.setScalar(p.size * (0.45 + 1.5 * Math.sqrt(t)));
      sprite.material.opacity = c.opacity * Math.min(1, 0.5 + t * 8) * (1 - t) ** 1.4;
      sprite.material.rotation += dt * (i % 2 ? 0.35 : -0.35);
    });
  });

  return (
    <>
      {Array.from({ length: PUFFS }, (_, i) => (
        <sprite
          key={i}
          visible={false}
          ref={(el) => {
            sprites.current[i] = el;
          }}
        >
          <spriteMaterial map={texture} color="#c6c2ba" transparent depthWrite={false} opacity={0} />
        </sprite>
      ))}
    </>
  );
}
