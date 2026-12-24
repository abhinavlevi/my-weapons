/** Pump shotgun only. Units: metres, radians, seconds, unless a name says otherwise. */
export const SHOTGUN_CONFIG = {
  /** Where the stock's grip sits in the trigger hand. Same meaning as the pistol's. */
  grip: {
    origin: [0.094, 0.002, 0.024] as [number, number, number],
    yaw: 0.14,
    /** The stock slopes, so the barrel points higher than the knuckles */
    pitch: 0.45,
  },

  /** Points on the gun, in gun axes: x barrel, y up, z shooter's right. Origin = trigger hand. */
  points: {
    /** Middle of the forend when fully forward */
    forend: [0.383, 0.004, 0] as [number, number, number],
    loadingPort: [0.152, -0.014, 0] as [number, number, number],
    ejectionPort: [0.165, 0.03, 0.022] as [number, number, number],
    muzzle: [0.612, 0.036, 0] as [number, number, number],
    /** Middle of the end of the stock */
    butt: [-0.251, -0.054, 0] as [number, number, number],
  },

  occluder: {
    gripHalfWidth: 0.0185,
    guardHalfWidth: 0.0085,
    frontstrapX: 0.012,
    maxPush: 0.05,
    forendRadius: 0.0225,
  },

  action: {
    tubeCapacity: 5,
    firingMs: 220,
    /** One shell sliding into the tube */
    loadingMs: 260,
    /** Distance the forend slides */
    pumpTravel: 0.07,
    /** Keyboard pump: reaches the back, then the front */
    keyPumpBackMs: 190,
    keyPumpForwardMs: 390,
  },

  aim: {
    /** One hand cannot hold the long end up: it drops this far toward the floor */
    droop: 0.42,
    /** Ease between one-hand and two-hand aim (time constant) */
    easeTau: 0.12,
    /** Extra smoothing with both hands on, and the most it may lag */
    steadyTau: 0.05,
    steadyMaxAngle: 0.12,
    /** The pump hand cannot be further from the grip than this, whatever its estimated depth (m) */
    maxReach: 0.47,
  },

  /** Stock against the shoulder on the trigger side. Distances are as seen on screen, in metres. */
  shoulder: {
    /** The end of the stock this close to the pocket for holdMs seats it; past `away` it leaves */
    near: 0.13,
    away: 0.24,
    holdMs: 150,
    leaveMs: 250,
    /** The grip may be this much further from the shoulder than the stock is long */
    slack: 0.13,
    slackAway: 0.22,
    /** Shoulder out of view for this long: back to holding by the hands */
    unseenMs: 900,
    /** Time to move in or out */
    blendMs: 280,
    pocketTau: 0.09,
    /** Pull of each point on the line of the gun */
    weights: { grip: 4, pocket: 3, pump: 1 },
    /** Extra steadying of the aim (s), and the share of recoil left */
    steadyTau: 0.12,
    recoil: 0.45,
  },

  gestures: {
    /**
     * Invisible grab zone around the forend, much larger than what is drawn (radius 0.02).
     * Distances are as seen on screen, in metres; depth only has to be roughly right.
     */
    pumpGrab: {
      radius: 0.13,
      /** Forend stretched this far at both ends */
      stretch: 0.04,
      /** This close to the middle of the forend (this share of its length), the hand is plainly on it: this wins over a shell */
      core: 0.043,
      coreShare: 0.6,
      maxDepthGap: 0.4,
      /** Roughly cupped: 0 = flat hand, 1 = fist */
      minCurl: 0.15,
      holdMs: 150,
      /** With a shell in that hand, or low where shells are, make sure it is really meant */
      holdLongMs: 260,
      /** The forend lights up from this distance on */
      hintRadius: 0.19,
    },
    /** Held until the hand is clearly away: this far off the barrel (m) or outside this range, for letGoMs */
    pumpHold: {
      letGoMs: 170,
      maxAside: 0.17,
      min: 0.13,
      max: 0.68,
      /** Hand not seen (hands overlap): keep holding this long */
      unseenMs: 1200,
      /** After a gap this long the hand's place is taken as it is, not as a pump stroke */
      rejoinMs: 160,
      /** The hand has arrived once slower than speed (m/s) for forMs, or after maxMs; only then can it pump */
      arrive: { speed: 0.3, forMs: 60, maxMs: 700 },
      /** The forend meets the hand where it took hold, within these limits (m) */
      shift: [-0.02, 0.05] as [number, number],
    },
    /**
     * A hand leaving the forend also gets closer to the grip. The forend stops following once the
     * hand is this far off the barrel (m) and that is this share of its movement along it.
     */
    aside: { from: 0.035, share: 0.75, adaptMs: 800 },
    pump: {
      /** Fractions of full travel. Leaving the front... */
      startAt: 0.25,
      /** ...fully back... */
      backAt: 0.88,
      /** ...and fully forward again */
      forwardAt: 0.1,
      /** Hand distance smoothing (time constant, ms) */
      smoothMs: 22,
      /** Past a limit the forend stops; the hand's zero point follows it at this rate */
      overshootMs: 110,
      /** Slow drift of a resting hand is not a pump */
      driftMs: 600,
    },
    /** Other hand low in the frame picks up a shell. 0 = middle of the screen, 1 = bottom. */
    pickUp: { on: 0.5, off: 0.35, holdMs: 60 },
    /** ...but not straight after loading, until the hand has moved this far from the port */
    pickUpClearance: 0.12,
    /** Shell to loading port, 0..1; this distance counts as zero */
    load: { on: 0.55, off: 0.3, holdMs: 60, maxDistance: 0.15 },
  },

  recoil: {
    /** Seconds to throw the gun up, and to come back down; the shot frame starts `lead` into it */
    attack: 0.016,
    release: 0.21,
    lead: 0.008,
    /** Full kick: muzzle climb (rad) and push to the rear (m) */
    climb: 0.34,
    push: 0.038,
    /** Share of the kick left with both hands on */
    twoHandFactor: 0.6,
  },

  impact: {
    /** Sizes in metres; gunLight is the strength of the light on the gun itself */
    flash: { holdMs: 40, fadeMs: 75, lightTau: 80, size: 0.72, gunLight: 1.4 },
    /** Largest shift as a share of the screen height, how fast it dies (s), and how fast it rattles */
    shake: { share: 0.014, tau: 0.075, hz: 17 },
    smoke: { puffs: 6, seconds: 1.5, size: 0.14, speed: 0.75, rise: 0.08, opacity: 0.85 },
  },

  sound: {
    /** Pump speed (full strokes per second) that plays the recordings as they are */
    normalSpeed: 5,
    /** Below this the forend makes no scraping sound */
    quietBelow: 0.6,
    /** How far a spent shell falls before it is heard (m) */
    floorDrop: 1.1,
  },
};
