import { emptyTriggerReadout } from '@/weapons/shared/trigger';
import { SHOTGUN_CONFIG } from './config';
import type { ShotgunGestureReadout } from './gestures';
import type { ShoulderState } from './shoulder';
import type { ShotgunMode, ShotgunState } from './machine';

/** Keyboard stand-ins for the gestures */
export type ShotgunCommand =
  | 'triggerDown'
  | 'triggerUp'
  | 'pump'
  | 'loadShell'
  | 'toggleSupport'
  | 'toggleHolster';

export const SHOTGUN_KEYS: Record<string, ShotgunCommand> = {
  ' ': 'triggerDown',
  t: 'pump',
  r: 'loadShell',
  g: 'toggleSupport',
  h: 'toggleHolster',
};
export const SHOTGUN_HELP = 'Space: Trigger · G: Hand on pump · T: Pump · R: Load one shell · H: Holster';

export interface ShotgunHud {
  weapon: 'shotgun';
  /** The index finger is too unclear at this distance to fire */
  moveCloser: boolean;
  mode: ShotgunMode;
  tube: number;
  chamber: ShotgunState['chamber'];
  action: ShotgunState['action'];
  /** The other hand is carrying a shell */
  holdingShell: boolean;
  safetyOn: boolean;
  /** Both hands on the gun */
  clutched: boolean;
  gunHand: boolean;
}

export type ShotgunReadout = ShotgunGestureReadout & {
  lastBlocked: string;
  shoulder: ShoulderState;
  /** End of the stock to the shoulder pocket, as seen on screen (m) */
  shoulderDistance: number;
};

export const emptyShotgunReadout = (): ShotgunReadout => ({
  ...emptyTriggerReadout(),
  pumpGrab: 0,
  pumpDistance: Infinity,
  attach: 'free',
  canGrab: false,
  pumpHeld: false,
  pump: 0,
  pickUp: 0,
  holdingShell: false,
  load: 0,
  lastBlocked: '',
  shoulder: 'no shoulder',
  shoulderDistance: Infinity,
});

const FULL = SHOTGUN_CONFIG.action.tubeCapacity;

export function shotgunStatus(hud: ShotgunHud): string {
  const ammo = `${hud.tube}${hud.chamber === 'live' ? '+1' : ''}`;
  if (hud.mode === 'holstered') return 'HOLSTERED';
  if (hud.safetyOn) return `SAFE · ${ammo}`;
  if (hud.holdingShell)
    return hud.tube >= FULL ? `${ammo} · TUBE FULL` : `${ammo} · PUSH SHELL IN UNDER RECEIVER`;
  const hand = hud.clutched ? '' : ' · HAND ON PUMP';
  switch (hud.mode) {
    case 'pumping':
      return `${ammo}${hand || (hud.action === 'back' ? ' · PUSH FORWARD' : ' · PULL ALL THE WAY BACK')}`;
    case 'loading':
      return `${ammo} · LOADING`;
    case 'spent':
      return hud.tube ? `${ammo}${hand || ' · PUMP'}` : 'EMPTY · REACH DOWN FOR A SHELL';
    case 'empty':
      return hud.tube ? `${ammo}${hand || ' · PUMP TO CHAMBER'}` : 'EMPTY · REACH DOWN FOR A SHELL';
    default:
      return `${ammo} · 12 GAUGE`;
  }
}

const MODE_LABEL: Record<ShotgunMode, string> = {
  holstered: 'holstered',
  ready: 'ready',
  firing: 'firing',
  spent: 'fired, needs pumping',
  empty: 'chamber empty',
  pumping: 'pumping',
  loading: 'loading a shell',
};

const cm = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? ` · ${Math.round(v * 100)} cm` : '');
const percent = (v: number) => `${Math.round(v * 100)}%`;

export const shotgunStateRows = (hud: ShotgunHud, r?: ShotgunReadout): [string, string][] => [
  ['State', MODE_LABEL[hud.mode]],
  ['Tube', `${hud.tube} / ${FULL}`],
  ['Chamber', hud.chamber === 'live' ? 'live shell' : hud.chamber === 'spent' ? 'fired shell' : 'empty'],
  ['Action', hud.action === 'closed' ? 'closed' : hud.action === 'back' ? 'been fully back' : 'partly open'],
  ['Last blocked', r?.lastBlocked || '-'],
];

export const shotgunGestureRows = (r?: ShotgunReadout): [string, string][] => [
  ['Hand on pump', `${percent(r?.pumpGrab ?? 0)}${r?.pumpHeld ? ' · on' : ''}`],
  ['Attach state', `${r?.attach ?? 'free'}${cm(r?.pumpDistance)}`],
  ['Shoulder', `${r?.shoulder ?? 'no shoulder'}${cm(r?.shoulderDistance)}`],
  ['Pump travel', percent(r?.pump ?? 0)],
  ['Shell pick-up', `${percent(r?.pickUp ?? 0)}${r?.holdingShell ? ' · holding' : ''}`],
  ['Shell at port', percent(r?.load ?? 0)],
];
