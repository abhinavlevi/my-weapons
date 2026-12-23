import { ARCalibration } from '@/types/ar';

/** The user's fine-tuning on top of AR_CONFIG.grip, so "no change" is all zeros. */
export const DEFAULT_PISTOL_CALIBRATION: ARCalibration = {
  offset: [0, 0, 0],
  rotationOffset: [0, 0, 0],
  baseScale: 1,
};

const STORAGE_KEY = 'firelab_pistol_ar_cal_v11';

export function loadPistolCalibration(): ARCalibration {
  if (typeof window === 'undefined') return { ...DEFAULT_PISTOL_CALIBRATION };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PISTOL_CALIBRATION };
    return { ...DEFAULT_PISTOL_CALIBRATION, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PISTOL_CALIBRATION };
  }
}

export function savePistolCalibration(cal: ARCalibration) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cal));
  } catch {
    /* ignore */
  }
}
