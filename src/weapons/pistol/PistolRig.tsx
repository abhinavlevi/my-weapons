'use client';

import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { ARCalibration, HandTransform, PistolCommand, PistolHud, PistolReadout } from '@/types/ar';
import type { WeaponCommand } from '@/weapons';
import { AR_CONFIG } from '@/config/arConfig';
import { audioEngine } from '@/lib/audio';
import { landmarkRecorder } from '@/lib/recorder';
import {
  PistolMagazine,
  type PistolVisualState,
  RealisticPistol,
} from '@/components/ar/RealisticPistol';
import { type Ejected, ejectedPool, EjectedPool } from '@/weapons/shared/EjectedPool';
import { palmCentre } from '@/weapons/shared/trigger';
import { GestureEngine, PISTOL_POINTS } from './gestures';
import {
  initialPistol,
  type PistolEffect,
  type PistolEvent,
  pistolReducer,
  type PistolState,
} from './machine';

interface DroppedMagazine {
  /** 'guided' slides down the magazine well, 'falling' is free fall */
  phase: 'gone' | 'guided' | 'falling';
  travelled: number;
  speed: number;
  velocity: THREE.Vector3;
  age: number;
}

interface PistolRigProps {
  /** False while another weapon is out: hidden and ignoring input, ammunition kept */
  active: boolean;
  gunRef: React.MutableRefObject<HandTransform>;
  supportRef: React.MutableRefObject<HandTransform>;
  gunAlphaRef: React.MutableRefObject<number>;
  supportAlphaRef: React.MutableRefObject<number>;
  calibration: ARCalibration;
  safetyOn: boolean;
  commandsRef: React.MutableRefObject<WeaponCommand[]>;
  readoutRef: React.MutableRefObject<PistolReadout>;
  onHudChange: (hud: PistolHud) => void;
}

/** The pistol: state machine, gestures, moving parts, dropped magazine and casings. */
export function PistolRig({
  active,
  gunRef,
  supportRef,
  gunAlphaRef,
  supportAlphaRef,
  calibration,
  safetyOn,
  commandsRef,
  readoutRef,
  onHudChange,
}: PistolRigProps) {
  const rootRef = useRef<THREE.Group>(null);
  const pistolLocalRef = useRef<THREE.Group>(null);
  const heldMagRef = useRef<THREE.Group>(null);
  const droppedMagRef = useRef<THREE.Group>(null);

  const machineRef = useRef<PistolState>(initialPistol());
  const [gestures] = useState(() => new GestureEngine());

  const visualRef = useRef<PistolVisualState>({
    slideOpen: 0,
    triggerPull: 0,
    hasMag: true,
    magDrop: 0,
    rounds: AR_CONFIG.pistol.magazineCapacity,
    chambered: true,
    safetyOn: false,
    muzzleFlash: 0,
  });

  const simRef = useRef({
    /** Time of the pending SETTLE, or Infinity */
    settleAt: Infinity,
    /** Keyboard rack timeline start, or null */
    keyRackAt: null as number | null,
    keyHolstered: false,
    keySupport: false,
    slideCyclePulse: 0,
    recoilPos: 0,
    recoilVel: 0,
    /** 0..1 eased two-hand support */
    support: 0,
    steadied: new THREE.Quaternion(),
    wasVisible: false,
    lastGun: 0,
    lastSupport: 0,
    gunFreshAt: 0,
    supportFreshAt: 0,
    gesturesAt: 0,
    lastHudSync: 0,
  });

  const droppedRef = useRef<DroppedMagazine>({
    phase: 'gone',
    travelled: 0,
    speed: 0,
    velocity: new THREE.Vector3(),
    age: 0,
  });

  const casingsRef = useRef<Ejected[]>(ejectedPool());
  const brass = useMemo(
    () => ({
      geometry: new THREE.CylinderGeometry(0.0048, 0.0048, 0.019, 12),
      material: new THREE.MeshStandardMaterial({ color: '#d4a84f', metalness: 0.92, roughness: 0.22 }),
    }),
    []
  );

  const tmp = useMemo(
    () => ({
      port: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      down: new THREE.Vector3(),
      prev: new THREE.Vector3(),
      gunPos: new THREE.Vector3(),
      gunQuat: new THREE.Quaternion(),
    }),
    []
  );

  const spawnCasing = () => {
    const slot = casingsRef.current.find((c) => !c.active) ?? casingsRef.current[0];
    if (!pistolLocalRef.current) return;
    tmp.port.set(0.068, 0.072, 0.018);
    pistolLocalRef.current.localToWorld(tmp.port);
    pistolLocalRef.current.getWorldQuaternion(tmp.gunQuat);
    tmp.right.set(0, 0, 1).applyQuaternion(tmp.gunQuat);
    tmp.up.set(0, 1, 0).applyQuaternion(tmp.gunQuat);
    tmp.fwd.set(1, 0, 0).applyQuaternion(tmp.gunQuat);

    slot.active = true;
    slot.age = 0;
    slot.pos.copy(tmp.port);
    slot.vel
      .copy(tmp.right)
      .multiplyScalar(0.9)
      .addScaledVector(tmp.up, 1.35)
      .addScaledVector(tmp.fwd, -0.3);
    slot.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    slot.rotVel.set(18, 12, 22);
  };

  const runEffect = (effect: PistolEffect) => {
    const sim = simRef.current;
    const v = visualRef.current;
    switch (effect) {
      case 'shot':
        audioEngine.playFire();
        audioEngine.playCasingBounce();
        spawnCasing();
        v.muzzleFlash = 1;
        sim.slideCyclePulse = 1;
        sim.recoilVel +=
          AR_CONFIG.recoil.kick *
          THREE.MathUtils.lerp(1, AR_CONFIG.support.recoilFactor, sim.support);
        break;
      case 'dryClick':
        audioEngine.playHammerCock();
        break;
      case 'magDropped':
        audioEngine.playMagEject();
        Object.assign(droppedRef.current, { phase: 'guided', travelled: 0, speed: 0, age: 0 });
        break;
      case 'magSeated':
        audioEngine.playMagSeat();
        v.magDrop = 0.35;
        break;
      case 'liveRoundEjected':
        audioEngine.playCasingBounce();
        spawnCasing();
        break;
      case 'slideForward':
        audioEngine.playSlideRack(false);
        break;
      case 'slideLocked':
        audioEngine.playSlideLock();
        break;
    }
  };

  const dispatch = (event: PistolEvent, now: number) => {
    const sim = simRef.current;
    const result = pistolReducer(machineRef.current, event);
    machineRef.current = result.state;
    result.effects.forEach((effect) => {
      runEffect(effect);
      landmarkRecorder.event(effect);
    });
    if (result.effects.includes('shot')) sim.settleAt = now + AR_CONFIG.pistol.firingMs;
    if (result.effects.includes('magSeated')) sim.settleAt = now + AR_CONFIG.pistol.seatingMs;
    if (result.blocked && event.type !== 'SETTLE')
      readoutRef.current.lastBlocked = `${event.type.toLowerCase().replace(/_/g, ' ')}: ${result.blocked}`;
  };

  const runCommand = (command: PistolCommand, now: number) => {
    const sim = simRef.current;
    switch (command) {
      case 'triggerDown':
        return dispatch({ type: 'TRIGGER_PULL', source: 'key' }, now);
      case 'triggerUp':
        return dispatch({ type: 'TRIGGER_RELEASE', source: 'key' }, now);
      case 'magRelease':
        return dispatch({ type: 'MAG_RELEASE' }, now);
      case 'magInsert':
        return dispatch(
          { type: 'MAG_INSERT', rounds: AR_CONFIG.pistol.magazineCapacity },
          now
        );
      case 'rack':
        dispatch({ type: 'RACK_GRAB' }, now);
        if (machineRef.current.mode === 'racking' && !gestures.racking) sim.keyRackAt = now;
        return;
      case 'toggleSupport':
        sim.keySupport = !sim.keySupport;
        return;
      case 'toggleHolster':
        sim.keyHolstered = !sim.keyHolstered;
        return;
    }
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const gun = gunRef.current;
    const sup = supportRef.current;
    const v = visualRef.current;
    const sim = simRef.current;
    const dropped = droppedRef.current;
    const root = rootRef.current;
    const pistol = pistolLocalRef.current;
    if (!root || !pistol) return;

    if (machineRef.current.safetyOn !== safetyOn) dispatch({ type: 'SET_SAFETY', on: safetyOn }, now);

    // A new capture time means a new detection
    if (gun.capturedAt !== sim.lastGun) {
      sim.lastGun = gun.capturedAt;
      sim.gunFreshAt = gun.detected ? now : 0;
    }
    if (sup.capturedAt !== sim.lastSupport) {
      sim.lastSupport = sup.capturedAt;
      sim.supportFreshAt = sup.detected ? now : 0;
    }
    const handShown = gunAlphaRef.current > 0 && gun.points.length === 21;
    const drawn = active && handShown && !sim.keyHolstered;

    // Place the pistol first, so gestures are measured against where it is drawn
    if (drawn) {
      root.position.copy(gun.position);
      if (!sim.wasVisible) sim.steadied.copy(gun.quaternion);
      const steady = AR_CONFIG.support;
      const tau = steady.steadyTau * sim.support;
      sim.steadied.slerp(gun.quaternion, tau > 1e-3 ? 1 - Math.exp(-dt / tau) : 1);
      const behind = sim.steadied.angleTo(gun.quaternion);
      if (behind > steady.steadyMaxAngle)
        sim.steadied.slerp(gun.quaternion, 1 - steady.steadyMaxAngle / behind);
      root.quaternion.copy(sim.steadied);
      root.scale.setScalar(gun.scale * calibration.baseScale);

      const rc = AR_CONFIG.recoil;
      sim.recoilVel += (-rc.stiffness * sim.recoilPos - rc.damping * sim.recoilVel) * dt;
      sim.recoilPos += sim.recoilVel * dt;

      // Fine-tuning is stored for a right hand; mirror it for a left
      const side = gun.handedness === 'Right' ? 1 : -1;
      pistol.position.set(
        calibration.offset[0] - sim.recoilPos * rc.push,
        calibration.offset[1],
        calibration.offset[2] * side
      );
      pistol.rotation.set(
        calibration.rotationOffset[0] * side,
        calibration.rotationOffset[1] * side,
        calibration.rotationOffset[2] + sim.recoilPos * rc.climb
      );
      root.updateMatrixWorld(true);
    }
    sim.wasVisible = drawn;
    root.visible = drawn;

    if (drawn && machineRef.current.mode === 'holstered') dispatch({ type: 'DRAW' }, now);
    if (!drawn && machineRef.current.mode !== 'holstered') {
      dispatch({ type: 'HOLSTER' }, now);
      gestures.reset();
      dispatch({ type: 'TRIGGER_RELEASE', source: 'hand' }, now);
      sim.settleAt = Infinity;
      sim.keyRackAt = null;
      sim.slideCyclePulse = 0;
    }

    if (active)
      for (const command of commandsRef.current.splice(0)) runCommand(command as PistolCommand, now);
    else if (machineRef.current.triggerHeld.key)
      dispatch({ type: 'TRIGGER_RELEASE', source: 'key' }, now);

    if (now >= sim.settleAt) {
      sim.settleAt = Infinity;
      dispatch({ type: 'SETTLE' }, now);
    }

    // Keyboard rack plays the same three events as the gesture
    if (sim.keyRackAt !== null) {
      const t = now - sim.keyRackAt;
      if (machineRef.current.mode !== 'racking') sim.keyRackAt = null;
      else if (t >= AR_CONFIG.pistol.keyRackReleaseMs) {
        sim.keyRackAt = null;
        dispatch({ type: 'RACK_LET_GO' }, now);
      } else if (t >= AR_CONFIG.pistol.keyRackBackMs && !machineRef.current.rackedBack) {
        dispatch({ type: 'RACK_BACK' }, now);
      }
    }

    // Gestures run once per new detection, or when tracking has just gone quiet
    const stale = AR_CONFIG.gestures.staleMs;
    const gunFresh = now - sim.gunFreshAt < stale;
    const supportFresh = now - sim.supportFreshAt < stale;
    const newest = Math.max(sim.gunFreshAt, sim.supportFreshAt);
    if (drawn && (newest > sim.gesturesAt || (!gunFresh && !supportFresh))) {
      const dtMs = Math.min(now - (sim.gesturesAt || now), 100);
      sim.gesturesAt = now;
      pistol.getWorldPosition(tmp.gunPos);
      pistol.getWorldQuaternion(tmp.gunQuat);
      const m = machineRef.current;
      const events = gestures.update({
        gun: gunFresh ? gun : null,
        support: supportFresh && sup.points.length === 21 ? sup : null,
        supportGone: now - sim.supportFreshAt > AR_CONFIG.tracking.holdMs,
        pistolPosition: tmp.gunPos,
        pistolQuaternion: tmp.gunQuat,
        mode: m.mode,
        slideLocked: m.slideLocked,
        hasMagazine: m.magazine !== null,
        supportScreenDrop:
          sup.points.length === 21 ? -palmCentre(sup).project(state.camera).y : 0,
        dtMs,
      });
      for (const e of events) dispatch(e, now);
    }

    const m = machineRef.current;
    const supporting = drawn && (gestures.readout.supporting || sim.keySupport);
    sim.support = THREE.MathUtils.lerp(
      sim.support,
      supporting ? 1 : 0,
      1 - Math.exp(-dt / AR_CONFIG.support.easeTau)
    );

    // Moving parts
    v.safetyOn = m.safetyOn;
    v.hasMag = m.magazine !== null;
    v.rounds = m.magazine ?? 0;
    v.chambered = m.chambered;
    v.magDrop = Math.max(0, v.magDrop - (dt * 1000 * 0.35) / AR_CONFIG.pistol.seatingMs);
    v.muzzleFlash = Math.max(0, v.muzzleFlash - dt * 18);
    v.triggerPull = THREE.MathUtils.lerp(
      v.triggerPull,
      m.triggerHeld.key ? 1 : gestures.readout.trigger,
      1 - Math.exp(-60 * dt)
    );
    sim.slideCyclePulse = Math.max(0, sim.slideCyclePulse - dt * 11);
    if (m.mode === 'racking' && gestures.racking) {
      v.slideOpen = gestures.slidePull;
    } else {
      const target =
        m.slideLocked || m.mode === 'racking' ? 1 : sim.slideCyclePulse;
      v.slideOpen = THREE.MathUtils.lerp(v.slideOpen, target, 1 - Math.exp(-26 * dt));
    }

    // Magazine in the other hand
    if (heldMagRef.current) {
      const show =
        gestures.holdingMagazine && supportAlphaRef.current > 0 && sup.points.length === 21;
      heldMagRef.current.visible = show;
      if (show) {
        heldMagRef.current.position
          .copy(PISTOL_POINTS.heldMagazine)
          .applyQuaternion(sup.quaternion)
          .add(sup.position);
        heldMagRef.current.quaternion.copy(sup.quaternion);
        heldMagRef.current.scale.setScalar(calibration.baseScale);
      }
    }

    // Released magazine: slides out of the well, then falls straight down
    const magMesh = droppedMagRef.current;
    if (magMesh) {
      const cfg = AR_CONFIG.droppedMagazine;
      if (dropped.phase !== 'gone') {
        dropped.age += dt * 1000;
        if (dropped.age > cfg.lifeMs || (dropped.phase === 'guided' && !drawn)) dropped.phase = 'gone';
      }
      if (dropped.phase === 'guided') {
        pistol.getWorldQuaternion(tmp.gunQuat);
        tmp.down.copy(PISTOL_POINTS.wellDown).applyQuaternion(tmp.gunQuat);
        dropped.speed += Math.max(cfg.gravity * -tmp.down.y, cfg.minEject) * dt;
        dropped.travelled += dropped.speed * dt;
        tmp.prev.copy(PISTOL_POINTS.wellDown).multiplyScalar(dropped.travelled);
        magMesh.position.copy(pistol.localToWorld(tmp.prev));
        magMesh.quaternion.copy(tmp.gunQuat);
        if (dropped.travelled >= cfg.guide) {
          dropped.phase = 'falling';
          dropped.velocity.copy(tmp.down).multiplyScalar(dropped.speed);
        }
      } else if (dropped.phase === 'falling') {
        dropped.velocity.y -= cfg.gravity * dt;
        magMesh.position.addScaledVector(dropped.velocity, dt);
        magMesh.rotateZ(dt * 2.5);
      }
      magMesh.visible = dropped.phase !== 'gone';
      magMesh.scale.setScalar(calibration.baseScale);
    }

    if (!active) return;
    Object.assign(readoutRef.current, gestures.readout, { supporting });
    if (now - sim.lastHudSync > 100) {
      sim.lastHudSync = now;
      onHudChange({
        weapon: 'pistol',
        moveCloser: drawn && gestures.readout.moveCloser,
        mode: m.mode,
        rounds: m.magazine,
        chambered: m.chambered,
        slideLocked: m.slideLocked,
        holdingMag: gestures.holdingMagazine,
        safetyOn: m.safetyOn,
        clutched: supporting,
        gunHand: handShown,
      });
    }
  });

  return (
    <>
      <group ref={rootRef} visible={false}>
        <group ref={pistolLocalRef}>
          <RealisticPistol visualRef={visualRef} />
        </group>
      </group>

      {/* New magazine carried by the other hand */}
      <group ref={heldMagRef} visible={false}>
        <PistolMagazine rounds={AR_CONFIG.pistol.magazineCapacity} />
      </group>

      {/* Released magazine */}
      <group ref={droppedMagRef} visible={false}>
        <PistolMagazine rounds={0} />
      </group>

      {/* Physical ejected brass casings */}
      <EjectedPool
        itemsRef={casingsRef}
        render={() => <mesh geometry={brass.geometry} material={brass.material} />}
      />
    </>
  );
}
