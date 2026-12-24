import * as THREE from 'three';
import { SHOTGUN_CONFIG } from './config';

/**
 * What a shot does to the gun, the room and the screen, as plain functions of the time since the
 * shot. Everything is already under way at time 0, so the frame that fires shows it all.
 */
export class ShotImpact {
  /** Counts shots, so drawing code can tell a new one */
  shots = 0;
  /** Muzzle in camera space, and the direction it points; kept up to date by the rig */
  readonly muzzle = new THREE.Vector3();
  readonly forward = new THREE.Vector3(1, 0, 0);
  /** Different for every shot, 0..1 */
  variation = 0;
  private firedAt = -Infinity;
  private strength = 1;
  private leftover = 0;

  /** @param strength share of the full kick, less with both hands on the gun */
  fire(now: number, strength: number, variation = Math.random()) {
    this.leftover = this.kick(now);
    this.firedAt = now;
    this.strength = strength;
    this.variation = variation;
    this.shots++;
  }

  private since = (now: number) => (now - this.firedAt) / 1000;

  /** Recoil: up within a few frames, back down slowly. 0..1 of the full kick. */
  kick(now: number): number {
    const { attack, release, lead } = SHOTGUN_CONFIG.recoil;
    const t = this.since(now);
    if (!(t < 3)) return 0;
    const rise = 1 - Math.exp(-(t + lead) / attack);
    return Math.max(this.strength * rise, this.leftover) * Math.exp(-t / release);
  }

  /** Muzzle flash, 1 = full. */
  flash(now: number): number {
    const { holdMs, fadeMs } = SHOTGUN_CONFIG.impact.flash;
    return THREE.MathUtils.clamp(1 - (now - this.firedAt - holdMs) / fadeMs, 0, 1);
  }

  /** Light thrown on hands, face and gun; dies a little slower than the flash itself. */
  light(now: number): number {
    const { holdMs, lightTau } = SHOTGUN_CONFIG.impact.flash;
    const level = Math.exp(-Math.max(0, now - this.firedAt - holdMs) / lightTau);
    return level < 0.01 ? 0 : level;
  }

  /** Screen shake: offset as a share of the full shake, plus how strong it still is. */
  shake(now: number): { x: number; y: number; level: number } {
    const { tau, hz } = SHOTGUN_CONFIG.impact.shake;
    const t = this.since(now);
    const level = Math.exp(-t / tau);
    if (!(level > 0.03)) return { x: 0, y: 0, level: 0 };
    const w = 2 * Math.PI * hz * t;
    const phase = this.variation * 2 * Math.PI;
    return {
      x: level * Math.sin(w * 0.83 + phase) * 0.7,
      // Starts with a jolt, whatever the phase
      y: level * Math.cos(w),
      level,
    };
  }
}
