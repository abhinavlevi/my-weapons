'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { ARCalibration, HandTransform } from '@/types/ar';
import type { WeaponCommand } from '@/weapons';
import { AR_CONFIG } from '@/config/arConfig';
import { audioEngine } from '@/lib/audio';
import { type Body, shoulderPocket } from '@/lib/bodyPose';
import { landmarkRecorder } from '@/lib/recorder';
import { type Ejected, ejectedPool, EjectedPool } from '@/weapons/shared/EjectedPool';
import { palmCentre } from '@/weapons/shared/trigger';
import { SHOTGUN_CONFIG } from './config';
import { SHOTGUN_POINTS, shellPoint } from './gestures';
import type { ShotgunCommand, ShotgunHud, ShotgunReadout } from './hud';
import type { ShotImpact } from './impact';
import type { ShotgunLoop } from './loop';
import type { ShotgunEffect } from './machine';
import { MuzzleSmoke } from './MuzzleBlast';
import { fallTime, loadShotgunSounds, ShotgunSounds, type SoundBuffers } from './sounds';
import { ShotgunModel, ShotgunShell, type ShotgunVisualState } from './ShotgunModel';

interface ShotgunRigProps {
  /** False while another weapon is out: hidden and ignoring input, ammunition kept */
  active: boolean;
  loopRef: React.MutableRefObject<ShotgunLoop>;
  impactRef: React.RefObject<ShotImpact>;
  bodyRef: React.RefObject<Body | null>;
  gunRef: React.MutableRefObject<HandTransform>;
  supportRef: React.MutableRefObject<HandTransform>;
  gunAlphaRef: React.MutableRefObject<number>;
  supportAlphaRef: React.MutableRefObject<number>;
  calibration: ARCalibration;
  safetyOn: boolean;
  commandsRef: React.MutableRefObject<WeaponCommand[]>;
  readoutRef: React.MutableRefObject<ShotgunReadout>;
  onHudChange: (hud: ShotgunHud) => void;
}

/** Draws the shotgun and feeds it hands, keys and time. The behaviour itself is in ShotgunLoop. */
export function ShotgunRig({
  active,
  loopRef,
  impactRef,
  bodyRef,
  gunRef,
  supportRef,
  gunAlphaRef,
  supportAlphaRef,
  calibration,
  safetyOn,
  commandsRef,
  readoutRef,
  onHudChange,
}: ShotgunRigProps) {
  const rootRef = useRef<THREE.Group>(null);
  const localRef = useRef<THREE.Group>(null);
  const heldShellRef = useRef<THREE.Group>(null);
  const loadingShellRef = useRef<THREE.Group>(null);
  const visualRef = useRef<ShotgunVisualState>({
    pump: 0, triggerPull: 0, safetyOn: false, shift: 0, glow: 0,
  });
  const shellsRef = useRef<Ejected[]>(ejectedPool());
  /** [fired, live] version of each flying shell */
  const shellKinds = useRef<[THREE.Group | null, THREE.Group | null][]>([]);
  const simRef = useRef({
    keyHolstered: false,
    loadedAt: -Infinity,
    lastGun: 0,
    lastOther: 0,
    gunFreshAt: 0,
    otherFreshAt: 0,
    otherSeenAt: -Infinity,
    detectedAt: 0,
    lastHudSync: 0,
  });

  const buffersRef = useRef<SoundBuffers | null>(null);
  const soundsRef = useRef<ShotgunSounds | null>(null);
  useEffect(() => {
    let gone = false;
    loadShotgunSounds().then(
      (buffers) => {
        if (!gone) buffersRef.current = buffers;
      },
      (err) => console.warn('Shotgun recordings unavailable, using synthesised sounds:', err)
    );
    return () => {
      gone = true;
      soundsRef.current?.close();
      soundsRef.current = null;
    };
  }, []);

  /** Recordings once they are loaded and the browser allows sound; otherwise null */
  const sounds = () => {
    const ctx = audioEngine.running();
    if (!soundsRef.current && ctx && buffersRef.current)
      soundsRef.current = new ShotgunSounds(ctx, buffersRef.current);
    return ctx && soundsRef.current;
  };

  const eject = (live: boolean) => {
    const local = localRef.current;
    if (!local) return;
    const pool = shellsRef.current;
    const free = pool.findIndex((c) => !c.active);
    const index = free === -1 ? 0 : free;
    const slot = pool[index];
    const q = local.getWorldQuaternion(new THREE.Quaternion());
    slot.active = true;
    slot.age = 0;
    slot.pos.copy(local.localToWorld(SHOTGUN_POINTS.ejectionPort.clone()));
    // Out to the shooter's right, up and a little back
    slot.vel.set(-0.35, 1.25, 1.1).applyQuaternion(q);
    const lands = fallTime(slot.vel.y, SHOTGUN_CONFIG.sound.floorDrop);
    if (buffersRef.current) sounds()?.shellOnFloor(lands, audioEngine.mechanicalGain());
    else audioEngine.playShellBounce();
    slot.rot.setFromQuaternion(q);
    slot.rotVel.set(3, 9, 14);
    const kinds = shellKinds.current[index];
    if (kinds?.[0]) kinds[0].visible = !live;
    if (kinds?.[1]) kinds[1].visible = live;
  };

  const runEffect = (effect: ShotgunEffect) => {
    const sim = simRef.current;
    const loop = loopRef.current;
    landmarkRecorder.event(effect);
    const play = sounds();
    const volume = audioEngine.mechanicalGain();
    const recorded = buffersRef.current !== null;
    const stroke = loop.keyPumping ? SHOTGUN_CONFIG.sound.normalSpeed : loop.gestures.slide.strokeSpeed;
    switch (effect) {
      case 'shot':
        if (recorded) play?.fire(volume);
        else audioEngine.playShotgunFire();
        return impactRef.current.fire(
          performance.now(),
          THREE.MathUtils.lerp(1, SHOTGUN_CONFIG.recoil.twoHandFactor, loop.aim.hold) *
            THREE.MathUtils.lerp(1, SHOTGUN_CONFIG.shoulder.recoil, loop.aim.shoulder.amount)
        );
      case 'dryClick':
        return recorded ? play?.dryClick(volume) : audioEngine.playHammerCock();
      case 'pumpBack':
        return recorded ? play?.pump('back', stroke, volume) : audioEngine.playForendBack();
      case 'pumpForward':
        return recorded ? play?.pump('forward', stroke, volume) : audioEngine.playForendForward();
      case 'spentEjected':
      case 'liveEjected':
        return eject(effect === 'liveEjected');
      case 'shellLoaded':
        sim.loadedAt = performance.now();
        return recorded ? play?.loadShell(volume) : audioEngine.playShellLoad();
      case 'tubeFull':
        return audioEngine.playSlideLock();
      case 'shellChambered':
        return;
    }
  };
  useEffect(() => {
    loopRef.current.onEffect = runEffect;
    loopRef.current.onHold = (on) => landmarkRecorder.event(on ? 'pump grabbed' : 'pump let go');
  });

  const runCommand = (command: ShotgunCommand, now: number) => {
    const loop = loopRef.current;
    switch (command) {
      case 'triggerDown':
        return loop.dispatch({ type: 'TRIGGER_PULL', source: 'key' }, now);
      case 'triggerUp':
        return loop.dispatch({ type: 'TRIGGER_RELEASE', source: 'key' }, now);
      case 'pump':
        return loop.keyPump(now);
      case 'loadShell':
        return loop.dispatch({ type: 'LOAD_SHELL' }, now);
      case 'toggleSupport':
        return loop.dispatch(
          { type: loop.state.pumpHeld.key ? 'PUMP_LET_GO' : 'PUMP_GRAB', source: 'key' },
          now
        );
      case 'toggleHolster':
        simRef.current.keyHolstered = !simRef.current.keyHolstered;
    }
  };

  const applyKick = (root: THREE.Group, local: THREE.Group, kick: number) => {
    const rc = SHOTGUN_CONFIG.recoil;
    // Fine-tuning is stored for a right hand; mirror it for a left
    const side = gunRef.current.handedness === 'Right' ? 1 : -1;
    local.position.set(
      calibration.offset[0] - kick * rc.push,
      calibration.offset[1],
      calibration.offset[2] * side
    );
    local.rotation.set(
      calibration.rotationOffset[0] * side,
      calibration.rotationOffset[1] * side,
      calibration.rotationOffset[2] + kick * rc.climb
    );
    root.updateMatrixWorld(true);
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const loop = loopRef.current;
    const sim = simRef.current;
    const v = visualRef.current;
    const root = rootRef.current;
    const local = localRef.current;
    if (!root || !local) return;
    const gun = gunRef.current;
    const other = supportRef.current;

    if (loop.state.safetyOn !== safetyOn) loop.dispatch({ type: 'SET_SAFETY', on: safetyOn }, now);

    // A new capture time means a new detection
    if (gun.capturedAt !== sim.lastGun) {
      sim.lastGun = gun.capturedAt;
      sim.gunFreshAt = gun.detected ? now : 0;
    }
    if (other.capturedAt !== sim.lastOther) {
      sim.lastOther = other.capturedAt;
      sim.otherFreshAt = other.detected ? now : 0;
      sim.otherSeenAt = other.detected ? now : sim.otherSeenAt;
    }
    const stale = AR_CONFIG.gestures.staleMs;
    const gunFresh = now - sim.gunFreshAt < stale;
    const otherFresh = now - sim.otherFreshAt < stale && other.points.length === 21;
    const handShown = gunAlphaRef.current > 0 && gun.points.length === 21;
    const drawn = active && handShown && !sim.keyHolstered;

    if (drawn) {
      if (loop.state.mode === 'holstered') loop.dispatch({ type: 'DRAW' }, now);
      const body = bodyRef.current;
      loop.place(gun, otherFresh ? other : null, dt, body && shoulderPocket(body, gun.handedness));
      root.position.copy(loop.aim.position);
      root.quaternion.copy(loop.aim.quaternion);
      root.scale.setScalar(gun.scale * calibration.baseScale);

      applyKick(root, local, impactRef.current.kick(now));
    } else {
      loop.putAway(now);
    }
    root.visible = drawn;

    if (active)
      for (const command of commandsRef.current.splice(0)) runCommand(command as ShotgunCommand, now);
    else if (loop.state.triggerHeld.key)
      loop.dispatch({ type: 'TRIGGER_RELEASE', source: 'key' }, now);
    loop.tick(now);

    // Gestures run once per new detection, or when tracking has just gone quiet
    const newest = Math.max(sim.gunFreshAt, sim.otherFreshAt);
    if (drawn && (newest > sim.detectedAt || (!gunFresh && !otherFresh))) {
      const dtMs = Math.min(now - (sim.detectedAt || now), 100);
      sim.detectedAt = now;
      loop.detect(
        {
          gun: gunFresh ? gun : null,
          other: otherFresh ? other : null,
          otherGone: now - sim.otherFreshAt > AR_CONFIG.tracking.holdMs,
          otherMissingMs: now - sim.otherSeenAt,
          otherScreenDrop:
            other.points.length === 21 ? -palmCentre(other).project(state.camera).y : 0,
          dtMs,
        },
        now
      );
    }

    // Once more, as a shot may just have broken: gun, flash, light and shake start on this frame
    if (drawn) {
      const impact = impactRef.current;
      applyKick(root, local, impact.kick(now));
      impact.muzzle.copy(local.localToWorld(SHOTGUN_POINTS.muzzle.clone()));
      impact.forward.set(1, 0, 0).applyQuaternion(local.getWorldQuaternion(new THREE.Quaternion()));
    }

    // Moving parts
    const m = loop.state;
    const readout = loop.gestures.readout;
    const slide = loop.gestures.slide;
    if (loop.keyPumping) slide.position = m.action === 'back' ? 0 : 1;
    v.pump = THREE.MathUtils.lerp(
      v.pump,
      slide.position,
      1 - Math.exp(-(loop.keyPumping ? 18 : 45) * dt)
    );
    if (active) {
      const sliding = m.mode === 'pumping' || slide.position > 0;
      const speed = loop.keyPumping ? SHOTGUN_CONFIG.sound.normalSpeed : slide.speed;
      if (soundsRef.current && audioEngine.running())
        soundsRef.current.slide(drawn && sliding ? speed : 0, audioEngine.mechanicalGain());
    }
    v.safetyOn = m.safetyOn;
    v.shift = THREE.MathUtils.lerp(v.shift, loop.gestures.pumpHeld ? loop.gestures.shift : 0, 1 - Math.exp(-dt / 0.07));
    v.glow = THREE.MathUtils.lerp(v.glow, readout.canGrab && !m.pumpHeld.key ? 1 : 0, 1 - Math.exp(-dt / 0.05));
    v.triggerPull = THREE.MathUtils.lerp(
      v.triggerPull,
      m.triggerHeld.key ? 1 : readout.trigger,
      1 - Math.exp(-60 * dt)
    );

    // Shell between the other hand's fingertips, turned the way it has to go in
    if (heldShellRef.current) {
      const show = drawn && loop.gestures.holdingShell && supportAlphaRef.current > 0 && other.points.length === 21;
      heldShellRef.current.visible = show;
      if (show) {
        heldShellRef.current.position.copy(shellPoint(other));
        heldShellRef.current.quaternion.copy(loop.aim.quaternion);
        heldShellRef.current.scale.setScalar(calibration.baseScale);
      }
    }
    // The shell just pushed in, sliding up and forward into the tube
    if (loadingShellRef.current) {
      const t = (now - sim.loadedAt) / SHOTGUN_CONFIG.action.loadingMs;
      loadingShellRef.current.visible = t < 1;
      if (t < 1) loadingShellRef.current.position.set(0.125 + 0.1 * t, -0.024 + 0.031 * Math.min(1, t * 1.6), 0);
    }

    if (!active) return;
    Object.assign(readoutRef.current, readout, {
      lastBlocked: loop.lastBlocked,
      shoulder: loop.aim.shoulder.state,
      shoulderDistance: loop.aim.shoulder.distance,
    });
    if (now - sim.lastHudSync > 100) {
      sim.lastHudSync = now;
      onHudChange({
        weapon: 'shotgun',
        moveCloser: drawn && readout.moveCloser,
        mode: m.mode,
        tube: m.tube,
        chamber: m.chamber,
        action: m.action,
        holdingShell: loop.gestures.holdingShell,
        safetyOn: m.safetyOn,
        clutched: drawn && loop.bothHands,
        gunHand: handShown,
      });
    }
    // Before the model and the effects, which are drawn from what is set here
  }, -0.5);

  return (
    <>
      <group ref={rootRef} visible={false}>
        <group ref={localRef}>
          <ShotgunModel visualRef={visualRef} impactRef={impactRef} />
          <group ref={loadingShellRef} visible={false}>
            <ShotgunShell />
          </group>
        </group>
      </group>
      <group ref={heldShellRef} visible={false}>
        <ShotgunShell />
      </group>
      <MuzzleSmoke impactRef={impactRef} />
      <EjectedPool
        itemsRef={shellsRef}
        render={(i) =>
          [true, false].map((spent, k) => (
            <group
              key={k}
              ref={(el) => {
                (shellKinds.current[i] ??= [null, null])[k] = el;
              }}
            >
              <ShotgunShell spent={spent} />
            </group>
          ))
        }
      />
    </>
  );
}
