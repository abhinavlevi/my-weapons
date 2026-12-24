import type { ARCalibration } from '@/types/ar';
import type { WeaponId } from '@/weapons';

/** The user's fine-tuning on top of each weapon's grip point, so "no change" is all zeros. */
export const DEFAULT_CALIBRATION: ARCalibration = {
  offset: [0, 0, 0],
  rotationOffset: [0, 0, 0],
  baseScale: 1,
};

const STORAGE_KEY: Record<WeaponId, string> = {
  pistol: 'firelab_pistol_ar_cal_v11',
  shotgun: 'firelab_shotgun_ar_cal_v1',
};

export function loadCalibration(weapon: WeaponId): ARCalibration {
  if (typeof window === 'undefined') return { ...DEFAULT_CALIBRATION };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY[weapon]);
    if (!raw) return { ...DEFAULT_CALIBRATION };
    return { ...DEFAULT_CALIBRATION, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CALIBRATION };
  }
}

export function saveCalibration(weapon: WeaponId, cal: ARCalibration) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY[weapon], JSON.stringify(cal));
  } catch {
    /* ignore */
  }
}
