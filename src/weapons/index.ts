import type { ARCalibration, PistolCommand, PistolHud, PistolReadout } from '@/types/ar';
import {
  PISTOL_HELP,
  PISTOL_KEYS,
  pistolGestureRows,
  pistolStateRows,
  pistolStatus,
} from './pistol/hud';
import {
  SHOTGUN_HELP,
  SHOTGUN_KEYS,
  type ShotgunCommand,
  shotgunGestureRows,
  type ShotgunHud,
  type ShotgunReadout,
  shotgunStateRows,
  shotgunStatus,
} from './shotgun/hud';

/**
 * Each weapon's folder holds its config, state machine, gestures and drawing.
 * Tracking and the trigger finger are shared (src/lib, src/weapons/shared).
 */
export type WeaponId = 'pistol' | 'shotgun';
export type WeaponCommand = PistolCommand | ShotgunCommand;
export type WeaponHud = PistolHud | ShotgunHud;
export type WeaponCalibrations = Record<WeaponId, ARCalibration>;
export interface WeaponReadouts {
  pistol: { current: PistolReadout };
  shotgun: { current: ShotgunReadout };
}

export const WEAPONS: Record<
  WeaponId,
  { name: string; short: string; model: string; keys: Record<string, WeaponCommand>; help: string }
> = {
  pistol: { name: 'GLOCK 17', short: 'Pistol', model: 'Glock 17 Gen 5', keys: PISTOL_KEYS, help: PISTOL_HELP },
  shotgun: { name: 'PUMP SHOTGUN', short: 'Shotgun', model: 'Pump shotgun', keys: SHOTGUN_KEYS, help: SHOTGUN_HELP },
};

export const otherWeapon = (id: WeaponId): WeaponId => (id === 'pistol' ? 'shotgun' : 'pistol');

export const weaponStatus = (hud: WeaponHud) =>
  hud.weapon === 'pistol' ? pistolStatus(hud) : shotgunStatus(hud);

export const weaponStateRows = (hud: WeaponHud, r: WeaponReadouts) =>
  hud.weapon === 'pistol'
    ? pistolStateRows(hud, r.pistol.current)
    : shotgunStateRows(hud, r.shotgun.current);

export const weaponGestureRows = (id: WeaponId, r: WeaponReadouts) =>
  id === 'pistol' ? pistolGestureRows(r.pistol.current) : shotgunGestureRows(r.shotgun.current);
