import type { PistolCommand, PistolHud, PistolReadout } from '@/types/ar';
import { emptyTriggerReadout } from '@/weapons/shared/trigger';
import { PISTOL_CONFIG } from './config';

export const PISTOL_KEYS: Record<string, PistolCommand> = {
  ' ': 'triggerDown',
  m: 'magRelease',
  r: 'magInsert',
  t: 'rack',
  g: 'toggleSupport',
  h: 'toggleHolster',
};
export const PISTOL_HELP =
  'Space: Trigger · M: Release magazine · R: Insert magazine · T: Rack · G: Two-hand hold · H: Holster';

export const emptyPistolReadout = (): PistolReadout => ({
  ...emptyTriggerReadout(),
  magRelease: 0,
  magReleasePrimed: false,
  pickUp: 0,
  align: 0,
  slidePinch: 0,
  support: 0,
  supporting: false,
  holdingMagazine: false,
  lastBlocked: '',
});

export function pistolStatus(hud: PistolHud): string {
  const ammo = `${hud.rounds ?? 0}${hud.chambered ? '+1' : ''}`;
  if (hud.mode === 'holstered') return 'HOLSTERED';
  if (hud.safetyOn) return `SAFE · ${ammo}`;
  switch (hud.mode) {
    case 'racking':
      return 'SLIDE HELD · PULL BACK, LET GO';
    case 'magOut':
      return hud.holdingMag
        ? 'BRING MAGAZINE UP TO GRIP'
        : `NO MAGAZINE${hud.chambered ? ' · 1 CHAMBERED' : ''} · REACH DOWN`;
    case 'emptyLocked':
      return 'EMPTY · RAISE THUMB, PRESS DOWN';
    case 'magInserted':
      return hud.chambered ? 'MAGAZINE IN' : 'MAGAZINE IN · RACK SLIDE';
    default:
      return `${ammo} · 9MM`;
  }
}

const MODE_LABEL: Record<PistolHud['mode'], string> = {
  holstered: 'holstered',
  ready: 'ready',
  firing: 'firing',
  emptyLocked: 'empty, slide locked',
  magOut: 'magazine out',
  magInserted: 'magazine inserted',
  racking: 'slide racking',
};

const percent = (v: number) => `${Math.round(v * 100)}%`;

export const pistolStateRows = (hud: PistolHud, g?: PistolReadout): [string, string][] => [
  ['State', MODE_LABEL[hud.mode]],
  ['Magazine', hud.rounds === null ? 'out' : `${hud.rounds} / ${PISTOL_CONFIG.pistol.magazineCapacity}`],
  ['Chamber', hud.chambered ? 'loaded' : 'empty'],
  ['Slide', hud.slideLocked ? 'locked back' : hud.mode === 'racking' ? 'held' : 'forward'],
  ['Last blocked', g?.lastBlocked || '-'],
];

export const pistolGestureRows = (g?: PistolReadout): [string, string][] => {
  const score = (v: number | undefined, note?: string | false) =>
    `${percent(v ?? 0)}${note ? ` · ${note}` : ''}`;
  return [
    ['Thumb release', score(g?.magRelease, g?.magReleasePrimed && 'press now')],
    ['Magazine pick-up', score(g?.pickUp, g?.holdingMagazine && 'holding')],
    ['Magazine aligned', score(g?.align)],
    ['Slide pinch', score(g?.slidePinch)],
    ['Two-hand hold', score(g?.support, g?.supporting && 'on')],
  ];
};
