export type FirearmId =
  | 'glock-17'
  | 'glock-19'
  | 'colt-python'
  | 'mossberg-590'
  | 'beretta-92fs';

export type FirearmMechanism = 'pistol' | 'revolver' | 'shotgun';

export type ControlTab =
  | 'explore'
  | 'components'
  | 'animations'
  | 'customization'
  | 'inspection';

export type QualityPreset = 'low' | 'medium' | 'high';

export type FinishColor =
  | 'black'
  | 'stainless'
  | 'matte-grey'
  | 'desert-tan'
  | 'olive';

export type GripTexture =
  | 'polymer'
  | 'stippled'
  | 'walnut'
  | 'carbon'
  | 'rubber';

export type SurfaceSheen = 'matte' | 'satin' | 'polished';

export type CameraPresetId =
  | 'default'
  | 'side'
  | 'top'
  | 'first-person'
  | 'closeup';

export interface CustomizationState {
  finish: FinishColor;
  grip: GripTexture;
  sheen: SurfaceSheen;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface FirearmComponentDef {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  materialNote: string;
  hotspotPos: [number, number, number];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface AnimationActionDef {
  id: string;
  label: string;
  description: string;
  duration: number; // seconds at 1x speed
}

export interface FirearmSpec {
  id: FirearmId;
  index: string;
  name: string;
  category: string;
  mechanism: FirearmMechanism;
  tagline: string;
  caliberLabel: string;
  capacity: number;
  hasChamber: boolean;
  defaultCustomization: CustomizationState;
  cameraPresets: Record<CameraPresetId, CameraPreset>;
  components: FirearmComponentDef[];
  animations: AnimationActionDef[];
}

export interface AudioSettings {
  enabled: boolean;
  masterVolume: number; // 0..1
  mechanicalVolume: number; // 0..1
  uiVolume: number; // 0..1
}

export interface MechanicalState {
  /** 0 = closed/forward, 1 = locked back / open */
  slideOpen: number;
  /** 0 = seated, 1 = ejected/removed */
  magEjected: number;
  /** 0 = closed, 1 = swung out (revolver) */
  cylinderOpen: number;
  /** 0..5 index for revolver cylinder rotation */
  cylinderIndex: number;
  /** 0 = uncocked, 1 = cocked (revolver / Beretta) */
  hammerCocked: number;
  /** 0 = forward, 1 = pulled back (shotgun pump) */
  pumpBack: number;
  /** Number of rounds currently in magazine / tube / cylinder */
  magRounds: number;
  /** Whether a round is visually present in the chamber */
  chambered: boolean;
  /** Active chamber slots for revolver (6 booleans) */
  cylinderChambers: boolean[];
  /** Trigger visual pull 0..1 */
  triggerPull: number;
  /** Ejection visual pulse 0..1 */
  ejectPulse: number;
}
