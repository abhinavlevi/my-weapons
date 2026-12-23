/**
 * Every tunable for the hand-held AR prop lives here.
 * Units: metres, radians, seconds, unless a name says otherwise.
 */
export const AR_CONFIG = {
  camera: {
    /** Assumed vertical field of view of the full (uncropped) webcam frame. Typical laptop webcam. */
    videoFovYDeg: 42,
    near: 0.03,
    far: 20,
  },

  /**
   * One Euro filters: cutoff(Hz) = minCutoff + beta * speed.
   * Lower minCutoff = steadier when still. Higher beta = less lag when moving.
   */
  filter: {
    /** Landmark position on screen (tan-of-angle units) */
    ray: { minCutoff: 1.4, beta: 22, dCutoff: 1.5 },
    /** log(distance to camera) */
    depth: { minCutoff: 0.7, beta: 5, dCutoff: 1 },
    /** Palm rotation (rad) */
    rotation: { minCutoff: 1.0, beta: 3, dCutoff: 1.2 },
    /** Finger depth relative to its knuckle (m) */
    fingerDepth: { minCutoff: 1.0, beta: 12, dCutoff: 1 },
  },

  palmFit: {
    /** Trust in MediaPipe's noisy depth relative to pixel position (0..1) */
    depthWeight: 0.3,
    /** Cost (mm² per rad²) of jumping away from last frame's rotation; stops tilt flips */
    temporalWeight: 90,
    iterations: 7,
  },

  tracking: {
    minConfidence: 0.45,
    /** Freeze the last pose this long after tracking is lost, then fade */
    holdMs: 450,
    fadeOutMs: 400,
    fadeInMs: 140,
    /** Two detections closer than this (in palm lengths) are the same hand */
    duplicateDistance: 0.4,
    /** Largest believable move between detections (in palm lengths) */
    maxJump: 2.2,
    /** Extra matching cost when the left/right label disagrees */
    labelMismatchCost: 0.8,
    /** If the preferred hand is absent this long, accept the other one */
    rebindMs: 1200,
    /** Left/right vote: time constant, and the opposite vote needed to flip */
    handednessTau: 0.35,
    handednessFlipAt: 0.45,
  },

  /** Where the pistol sits in the palm. Measured in hand axes from the wrist. */
  grip: {
    /** [toward knuckles, toward index-finger side, out of the palm] */
    origin: [0.094, 0.002, 0.024] as [number, number, number],
    /** Barrel turns this much toward the palm side */
    yaw: 0.14,
    /** Barrel up (+) or down (-) relative to the forearm line */
    pitch: 0,
  },

  /** Invisible depth-only hand */
  occluder: {
    gripHalfWidth: 0.0165,
    guardHalfWidth: 0.0075,
    frontstrapX: 0.008,
    /** Max depth correction applied to a finger joint */
    maxPush: 0.05,
    palmHalfThickness: 0.011,
  },

  pistol: {
    magazineCapacity: 17,
    /** Slide cycles for this long after a shot; no other action is possible meanwhile */
    firingMs: 130,
    /** Magazine seating animation */
    seatingMs: 180,
    /** Keyboard rack: slide reaches the back, then is let go */
    keyRackBackMs: 160,
    keyRackReleaseMs: 300,
    slideTravel: 0.052,
  },

  /**
   * Gesture thresholds. Each gesture turns on at `on` and off at `off` (hysteresis), and must
   * stay past `on` for `holdMs`. Curl: 0 = straight, 1 = fully curled.
   */
  gestures: {
    /** Skip new gestures if the hand has not been detected for this long */
    staleMs: 120,
    /** Middle, ring and pinky closed around the grip */
    grip: { on: 0.5, off: 0.35, holdMs: 120 },
    trigger: {
      /** Index curl that fires */
      pull: 0.55,
      /** Index curl that counts as released */
      release: 0.36,
      /** After forming the grip, the index must stay straight this long before it can fire */
      armMs: 200,
      /** Quicker re-arm between shots */
      rearmMs: 40,
      /** If the other fingers' curl moves this much from its recent average, it is a fist closing */
      maxGripChange: 0.12,
      gripAverageMs: 150,
    },
    /** Raise the thumb high off the grip, then press it down. Height = tip above index knuckle. */
    magRelease: {
      raised: 0.05,
      pressed: 0.03,
      /** Thumb must stay raised this long, with the grip closed */
      raisedMs: 180,
      /** ...then come down within this time */
      pressWithinMs: 700,
    },
    /** Other hand low in the frame picks up a magazine. 0 = middle of the screen, 1 = bottom. */
    pickUp: { on: 0.5, off: 0.35, holdMs: 60 },
    /** Magazine to magazine-well match, 0..1. Distance and tilt that count as zero match: */
    align: { on: 0.5, off: 0.35, holdMs: 70, maxDistance: 0.11, maxAngle: 1.5 },
    /** Thumb-to-index distance mapped to 0..1 between these two */
    pinch: { on: 0.6, off: 0.25, holdMs: 50, closed: 0.015, open: 0.06 },
    slide: {
      /** The pinch must start this close to the slide */
      grabReach: 0.04,
      /** ...and is dropped when it wanders this far off the slide's line */
      loseReach: 0.11,
      /** Fraction of full travel that counts as racked */
      rackedAt: 0.8,
      /** Pull needed when the slide is already locked back */
      lockedPull: 0.01,
    },
    /** Other palm against the gun hand. Distance mapped to 0..1 between near and far. */
    support: { on: 0.55, off: 0.3, holdMs: 150, near: 0.05, far: 0.14, minCurl: 0.2 },
    /** Webcam depth is noisy, so depth differences between two hands count for less */
    depthTrust: 0.35,
  },

  support: {
    recoilFactor: 0.4,
    /** Extra rotation smoothing (time constant) and the most it may lag the hand */
    steadyTau: 0.12,
    steadyMaxAngle: 0.1,
    easeTau: 0.12,
  },

  recoil: { stiffness: 180, damping: 22, kick: 1.95, climb: 0.16, push: 0.018 },

  droppedMagazine: {
    gravity: 9.8,
    /** Least acceleration while leaving the grip, so it still falls out of a tilted gun */
    minEject: 3,
    /** Distance guided by the magazine well before free fall */
    guide: 0.1,
    lifeMs: 1500,
  },
};
