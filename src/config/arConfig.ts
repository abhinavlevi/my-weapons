import { PISTOL_CONFIG } from '@/weapons/pistol/config';

/**
 * Everything the weapons share: camera, tracking, trigger finger.
 * Each weapon's own numbers are in src/weapons/<name>/config.ts.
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
    ray: { minCutoff: 1.4, beta: 50, dCutoff: 4 },
    /** log(distance to camera) */
    depth: { minCutoff: 0.7, beta: 5, dCutoff: 1 },
    /** Palm rotation (rad) */
    rotation: { minCutoff: 1.0, beta: 3, dCutoff: 1.2 },
    /** Index finger bend (rad): quick, since it is the trigger */
    bend: { minCutoff: 3, beta: 2, dCutoff: 3 },
    /** Finger depth relative to its knuckle (m) */
    fingerDepth: { minCutoff: 1.0, beta: 12, dCutoff: 1 },
  },

  /** The live picture is always a little newer than the last detection; move the gun to match */
  prediction: {
    /** Never extrapolate further than this */
    maxMs: 60,
    /** Smoothing of the hand velocity used (time constant, ms) */
    velocityTauMs: 25,
  },

  palmFit: {
    /** Trust in MediaPipe's noisy depth relative to pixel position (0..1) */
    depthWeight: 0.3,
    /** Cost (mm² per rad²) of jumping away from last frame's rotation; stops tilt flips */
    temporalWeight: 90,
    iterations: 7,
    /** A joint further than this from the fitted hand (mm) loses influence */
    outlierMm: 6,
    /** Fastest believable turn (rad/s) plus slack per frame (rad); anything beyond is held */
    maxTurnRate: 12,
    turnSlack: 0.25,
    /** ...until the new reading has stayed consistent this long, then eased in at slewRate */
    acceptAfterMs: 250,
    slewRate: 10,
    /** Fastest believable change of distance (fraction per second) */
    maxDistanceRate: 2.5,
  },

  /** Pointing at the camera: fingers hide each other and MediaPipe guesses */
  endOn: {
    /** |cos| of the angle between barrel and line of sight: on above, off below */
    on: 0.75,
    off: 0.65,
    /** Must look end-on this long before the mode starts */
    enterMs: 60,
    /** Leave if the whole hand, wrist included, fits a different pose this well (mm)... */
    escapeFitMm: 5,
    /** ...with readings agreeing within this angle (rad) for this long */
    escapeAgree: 0.2,
    escapeMs: 150,
    /** Trust in the hidden wrist and thumb base, and in the finger joints facing the camera */
    hiddenWeight: 0.12,
    fingerWeight: 0.6,
    depthWeight: 0.1,
    temporalWeight: 500,
    outlierMm: 4,
    maxTurnRate: 5,
    turnSlack: 0.1,
    acceptAfterMs: 700,
    slewRate: 3,
    /** Slower rotation and distance smoothing while end-on */
    rotationMinCutoff: 0.6,
    maxDistanceRate: 0.9,
    /** A joint further than this from the remembered hand shape is replaced by it (m) */
    shapeTolerance: 0.022,
    /** How quickly the remembered shape follows a clearly seen hand (s) */
    shapeTau: 0.5,
  },

  /** A hand that is small in the picture is analysed in a full-resolution crop around it */
  farHand: {
    /** Palm length / picture width: crop below onSize (about 1.1 m away), stop above offSize */
    onSize: 0.062,
    offSize: 0.078,
    /** Ask the camera for 1080p when it offers that at the same frame rate */
    fullHd: true,
    /** Crop width in palm lengths, wide enough for both hands on a long gun */
    palmsAcross: 9,
    /** Never crop tighter than this share of the picture height */
    minSide: 0.3,
    /** Move the crop once a hand is this close to its edge, or its size is off by this factor */
    margin: 0.2,
    /** One hand on a long gun: room kept around both the hand and the place for the other (palms), and its margin */
    reachPalms: 5.5,
    reachMargin: 0.12,
    resizeAt: 1.4,
    /** Crops are handed to MediaPipe at this size */
    cropPixels: 640,
    /** After losing the hand, look in the same place this long before searching elsewhere */
    retryMs: 300,
    /** Size of the parts searched for a far hand, share of picture height */
    searchSide: 0.62,
  },

  /** Shoulders, from MediaPipe Pose (lite). Only runs while a weapon with a stock is out. */
  body: {
    model:
      'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    /** Time between readings: normally, and with the stock at or near the shoulder */
    everyMs: 200,
    everyNearMs: 100,
    minVisibility: 0.5,
    /** No reading for this long: the body is gone */
    forgetMs: 700,
    /** Smoothing (s): distance, speed, and easing onto each new reading */
    depthTau: 0.35,
    velocityTau: 0.15,
    smoothTau: 0.07,
    /** Follow the body's movement this far past the last reading, at no more than this speed (m/s) */
    predictMs: 160,
    maxSpeed: 1.2,
    /** Body size relative to the average person MediaPipe assumes, learned from the wrist */
    scaleMin: 0.7,
    scaleMax: 1.4,
    scaleTau: 1,
    /** Shoulder pocket from the shoulder joint (m): toward the neck, down, out of the chest */
    pocket: [0.045, 0.035, 0.05] as [number, number, number],
    /** Radii of the invisible body (m) */
    mask: { upperArm: 0.052, forearm: 0.04, shoulder: 0.066, chest: 0.075, head: 0.092, neck: 0.055 },
  },

  tracking: {
    minConfidence: 0.45,
    /** Freeze the last pose this long after tracking is lost, then fade */
    holdMs: 450,
    /** Longer when pointing at the camera, where MediaPipe drops the hand most often */
    holdForeshortenedMs: 900,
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

  /**
   * Gesture thresholds. Each gesture turns on at `on` and off at `off` (hysteresis), and must
   * stay past `on` for `holdMs`. Curl: 0 = straight, 1 = fully curled.
   */
  gestures: {
    /** Skip new gestures if the hand has not been detected for this long */
    staleMs: 120,
    /** Middle, ring and pinky closed around the grip */
    grip: { on: 0.5, off: 0.35, holdMs: 120 },
    /** Index bend in degrees = middle joint + part of the knuckle and end joints */
    trigger: {
      knuckleShare: 0.9,
      endJointShare: 0.3,
      /** Extra bend from your resting position to the break point, where the shot happens */
      breakDeg: 30,
      /**
       * Measured jitter of the bend (deg). Up to `quiet` nothing changes; from there to `loud`
       * smoothing and break point grow; above `loud` the finger is too unclear to fire at all.
       */
      noise: { quiet: 1.5, loud: 9, extraBreakDeg: 14, slowestCutoff: 1.4, tauMs: 500 },
      /** Fraction of that travel the finger must come back to before the next shot */
      resetAt: 0.45,
      /** A finger bent more than this is part of a fist, never a resting trigger finger */
      restMaxDeg: 100,
      /** The learned resting position follows a straightening finger fast, a drifting one slowly */
      restDownMs: 80,
      restUpMs: 1500,
      restDriftBelow: 0.35,
      /** After forming the grip, the finger must rest this long before it can fire */
      armMs: 200,
      /** Quicker re-arm between shots */
      rearmMs: 40,
      /** Travel appearing in one step from below this must be confirmed by the next frame */
      confirmBelow: 0.5,
      /** A folding finger can hide itself: a pull already past confirmBelow survives a gap this long */
      hiddenGapMs: 120,
      /** Other fingers' curl changing this much from its recent average is a hand closing */
      maxGripChange: 0.12,
      gripAverageMs: 150,
      /** No break while the whole hand turns (rad/s) or crosses the view (rad/s) faster than this */
      maxTurn: 1.6,
      maxSweep: 0.6,
      calmMs: 80,
      /** A pull that jerks the hand waits this long for it to settle, finger still bent, else is void */
      settleMs: 220,
    },
    /** How clearly the index finger is seen, 0..1. Below `off` the trigger is dead. */
    indexVisible: {
      on: 0.5,
      off: 0.35,
      holdMs: 60,
      /** Share of the bone's true length seen on screen: 0 below min, 1 above max */
      minLength: 0.2,
      maxLength: 0.5,
      /** Bone length error against the hand's size that means the landmarks are wrong */
      maxBoneError: 0.5,
      /** Another finger this close on screen and nearer the camera hides the joint (m) */
      hideRadius: 0.008,
      hideDepth: 0.01,
      minScore: 0.5,
      /** Unclear and further than this (m): the advice is to move closer */
      farFrom: 1,
      /** Say so once unclear time adds up to this; a folding finger only hides itself for a moment */
      adviseAfterMs: 400,
    },
    ...PISTOL_CONFIG.gestures,
    /** Webcam depth is noisy, so depth differences between two hands count for less */
    depthTrust: 0.35,
  },

  // The pistol's own numbers, kept reachable here because tracking uses its grip as the base hold
  grip: PISTOL_CONFIG.grip,
  occluder: PISTOL_CONFIG.occluder,
  pistol: PISTOL_CONFIG.pistol,
  support: PISTOL_CONFIG.support,
  recoil: PISTOL_CONFIG.recoil,
  droppedMagazine: PISTOL_CONFIG.droppedMagazine,
};
