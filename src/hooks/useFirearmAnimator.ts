'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FirearmSpec, MechanicalState } from '@/types/firearm';
import { createInitialMechanicalState } from '@/data/firearms';
import { audioEngine } from '@/lib/audio';

export interface ActiveSequence {
  actionId: string;
  label: string;
  duration: number;
  elapsed: number;
}

export function useFirearmAnimator(spec: FirearmSpec) {
  const [mechanical, setMechanical] = useState<MechanicalState>(() =>
    createInitialMechanicalState(spec)
  );
  const [activeSequence, setActiveSequence] = useState<ActiveSequence | null>(
    null
  );
  const [lastActionId, setLastActionId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.25 | 0.5 | 1>(1);
  const [impulseCount, setImpulseCount] = useState(0);

  const mechRef = useRef(mechanical);
  mechRef.current = mechanical;

  const firedMarkersRef = useRef<Set<string>>(new Set());
  const snapshotBeforeRef = useRef<MechanicalState | null>(null);

  // Reset cleanly whenever firearm changes
  useEffect(() => {
    setActiveSequence(null);
    setLastActionId(null);
    setIsPaused(false);
    firedMarkersRef.current.clear();
    setMechanical(createInitialMechanicalState(spec));
  }, [spec]);

  const fireOnce = (key: string, fn: () => void) => {
    if (!firedMarkersRef.current.has(key)) {
      firedMarkersRef.current.add(key);
      fn();
    }
  };

  const applySequenceFrame = useCallback(
    (actionId: string, progress: number) => {
      const p = Math.max(0, Math.min(1, progress));
      const base = snapshotBeforeRef.current ?? createInitialMechanicalState(spec);
      const isCompact = spec.id === 'glock-19';

      if (spec.mechanism === 'pistol') {
        if (actionId === 'cycle-slide') {
          const slideVal = p < 0.45 ? p / 0.45 : 1 - (p - 0.45) / 0.55;
          fireOnce('slide-start', () => audioEngine.playSlideRack(isCompact));
          setMechanical((prev) => ({
            ...prev,
            slideOpen: Math.max(0, Math.min(1, slideVal)),
            hammerCocked: spec.id === 'beretta-92fs' ? 1 : prev.hammerCocked,
          }));
        } else if (actionId === 'toggle-slide-lock') {
          const target = base.slideOpen > 0.5 ? 0 : 1;
          fireOnce('lock', () =>
            target === 1
              ? audioEngine.playSlideLock()
              : audioEngine.playSlideRack(isCompact)
          );
          setMechanical((prev) => ({
            ...prev,
            slideOpen: target === 1 ? p : 1 - p,
          }));
        } else if (actionId === 'cock-hammer') {
          const target = base.hammerCocked > 0.5 ? 0 : 1;
          fireOnce('hammer', () => audioEngine.playHammerCock());
          setMechanical((prev) => ({
            ...prev,
            hammerCocked: target === 1 ? p : 1 - p,
          }));
        } else if (actionId === 'toggle-magazine') {
          const ejecting = base.magEjected < 0.5;
          fireOnce('mag', () =>
            ejecting ? audioEngine.playMagEject() : audioEngine.playMagSeat()
          );
          setMechanical((prev) => ({
            ...prev,
            magEjected: ejecting ? p : 1 - p,
          }));
        } else if (actionId === 'fictional-load') {
          // 0..0.35 seat mag, 0.35..0.55 populate rounds, 0.55..1.0 cycle slide & chamber
          if (p < 0.35) {
            const sub = p / 0.35;
            fireOnce('load-mag', () => audioEngine.playMagSeat());
            setMechanical((prev) => ({
              ...prev,
              magEjected: Math.max(0, base.magEjected * (1 - sub)),
              magRounds: spec.capacity,
            }));
          } else if (p < 0.55) {
            fireOnce('load-tick', () => audioEngine.playCartridgeTick(2));
            setMechanical((prev) => ({
              ...prev,
              magEjected: 0,
              magRounds: spec.capacity,
            }));
          } else {
            const sub = (p - 0.55) / 0.45;
            const slideVal = sub < 0.45 ? sub / 0.45 : 1 - (sub - 0.45) / 0.55;
            fireOnce('load-rack', () => audioEngine.playSlideRack(isCompact));
            setMechanical((prev) => ({
              ...prev,
              magEjected: 0,
              slideOpen: Math.max(0, Math.min(1, slideVal)),
              chambered: sub > 0.55,
              magRounds: sub > 0.55 ? spec.capacity - 1 : spec.capacity,
              hammerCocked: spec.id === 'beretta-92fs' ? 1 : prev.hammerCocked,
            }));
          }
        } else if (actionId === 'fictional-unload') {
          // 0..0.45 lock slide & clear chamber, 0.45..1.0 eject mag & empty
          if (p < 0.45) {
            const sub = p / 0.45;
            fireOnce('unload-slide', () => audioEngine.playSlideLock());
            setMechanical((prev) => ({
              ...prev,
              slideOpen: sub,
              chambered: sub < 0.5 ? prev.chambered : false,
            }));
          } else {
            const sub = (p - 0.45) / 0.55;
            fireOnce('unload-mag', () => audioEngine.playMagEject());
            setMechanical((prev) => ({
              ...prev,
              slideOpen: 1,
              chambered: false,
              magEjected: sub,
              magRounds: sub > 0.7 ? 0 : prev.magRounds,
            }));
          }
        }
      } else if (spec.mechanism === 'revolver') {
        if (actionId === 'toggle-cylinder') {
          const opening = base.cylinderOpen < 0.5;
          fireOnce('cyl-latch', () => audioEngine.playCylinderLatch());
          setMechanical((prev) => ({
            ...prev,
            cylinderOpen: opening ? p : 1 - p,
          }));
        } else if (actionId === 'rotate-cylinder') {
          fireOnce('cyl-rot', () => audioEngine.playCylinderRotate());
          if (p >= 0.99) {
            setMechanical((prev) => ({
              ...prev,
              cylinderIndex: (base.cylinderIndex + 1) % 6,
            }));
          }
        } else if (actionId === 'cock-hammer') {
          const cocking = base.hammerCocked < 0.5;
          fireOnce('rev-hammer', () => {
            audioEngine.playHammerCock();
            if (cocking) audioEngine.playCylinderRotate();
          });
          setMechanical((prev) => ({
            ...prev,
            hammerCocked: cocking ? p : 1 - p,
            cylinderIndex:
              cocking && p >= 0.99
                ? (base.cylinderIndex + 1) % 6
                : prev.cylinderIndex,
          }));
        } else if (actionId === 'fictional-load') {
          // 0..0.25 swing out, 0.25..0.75 fill 6 chambers, 0.75..1.0 close
          if (p < 0.25) {
            const sub = p / 0.25;
            fireOnce('rev-load-open', () => audioEngine.playCylinderLatch());
            setMechanical((prev) => ({
              ...prev,
              cylinderOpen: Math.max(base.cylinderOpen, sub),
            }));
          } else if (p < 0.75) {
            const sub = (p - 0.25) / 0.5;
            const filledCount = Math.min(6, Math.floor(sub * 6) + 1);
            fireOnce(`rev-round-${filledCount}`, () =>
              audioEngine.playCartridgeTick(filledCount)
            );
            setMechanical((prev) => ({
              ...prev,
              cylinderOpen: 1,
              magRounds: filledCount,
              cylinderChambers: Array.from(
                { length: 6 },
                (_, idx) => idx < filledCount
              ),
            }));
          } else {
            const sub = (p - 0.75) / 0.25;
            fireOnce('rev-load-close', () => audioEngine.playCylinderLatch());
            setMechanical((prev) => ({
              ...prev,
              cylinderOpen: 1 - sub,
              magRounds: 6,
              cylinderChambers: [true, true, true, true, true, true],
            }));
          }
        } else if (actionId === 'fictional-unload') {
          if (p < 0.3) {
            const sub = p / 0.3;
            fireOnce('rev-un-open', () => audioEngine.playCylinderLatch());
            setMechanical((prev) => ({ ...prev, cylinderOpen: sub }));
          } else if (p < 0.7) {
            fireOnce('rev-un-eject', () => audioEngine.playMagEject());
            setMechanical((prev) => ({
              ...prev,
              cylinderOpen: 1,
              magRounds: 0,
              cylinderChambers: [false, false, false, false, false, false],
            }));
          } else {
            const sub = (p - 0.7) / 0.3;
            fireOnce('rev-un-close', () => audioEngine.playCylinderLatch());
            setMechanical((prev) => ({
              ...prev,
              cylinderOpen: 1 - sub,
              magRounds: 0,
              cylinderChambers: [false, false, false, false, false, false],
            }));
          }
        }
      } else if (spec.mechanism === 'shotgun') {
        if (actionId === 'pump-cycle') {
          if (p < 0.45) {
            fireOnce('pump-b', () => audioEngine.playPumpBack());
            setMechanical((prev) => ({ ...prev, pumpBack: p / 0.45 }));
          } else {
            fireOnce('pump-f', () => audioEngine.playPumpForward());
            setMechanical((prev) => ({
              ...prev,
              pumpBack: Math.max(0, 1 - (p - 0.45) / 0.55),
            }));
          }
        } else if (actionId === 'toggle-pump') {
          const opening = base.pumpBack < 0.5;
          fireOnce('pump-tog', () =>
            opening ? audioEngine.playPumpBack() : audioEngine.playPumpForward()
          );
          setMechanical((prev) => ({
            ...prev,
            pumpBack: opening ? p : 1 - p,
          }));
        } else if (actionId === 'fictional-load') {
          if (p < 0.65) {
            const sub = p / 0.65;
            const count = Math.min(8, Math.floor(sub * 8) + 1);
            fireOnce(`sg-load-${count}`, () => audioEngine.playCartridgeTick(count));
            setMechanical((prev) => ({
              ...prev,
              magRounds: count,
              pumpBack: 0,
            }));
          } else {
            const sub = (p - 0.65) / 0.35;
            if (sub < 0.45) {
              fireOnce('sg-pump-b', () => audioEngine.playPumpBack());
              setMechanical((prev) => ({
                ...prev,
                pumpBack: sub / 0.45,
              }));
            } else {
              fireOnce('sg-pump-f', () => audioEngine.playPumpForward());
              setMechanical((prev) => ({
                ...prev,
                pumpBack: Math.max(0, 1 - (sub - 0.45) / 0.55),
                chambered: true,
                magRounds: 7,
              }));
            }
          }
        } else if (actionId === 'fictional-unload') {
          if (p < 0.5) {
            fireOnce('sg-un-b', () => audioEngine.playPumpBack());
            setMechanical((prev) => ({
              ...prev,
              pumpBack: p / 0.5,
              chambered: false,
            }));
          } else {
            fireOnce('sg-un-f', () => audioEngine.playPumpForward());
            setMechanical((prev) => ({
              ...prev,
              pumpBack: 1,
              chambered: false,
              magRounds: 0,
            }));
          }
        }
      }
    },
    [spec]
  );

  // Animation loop
  useEffect(() => {
    if (!activeSequence || isPaused) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = ((now - lastTime) / 1000) * playbackSpeed;
      lastTime = now;

      setActiveSequence((prev) => {
        if (!prev) return null;
        const nextElapsed = prev.elapsed + dt;
        const progress = Math.min(1, nextElapsed / prev.duration);
        applySequenceFrame(prev.actionId, progress);
        if (progress >= 1) {
          return null;
        }
        return { ...prev, elapsed: nextElapsed };
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeSequence, isPaused, playbackSpeed, applySequenceFrame]);

  const triggerAnimation = useCallback(
    (actionId: string) => {
      const def = spec.animations.find((a) => a.id === actionId);
      if (!def) return;
      firedMarkersRef.current.clear();
      snapshotBeforeRef.current = { ...mechRef.current };
      setLastActionId(actionId);
      setIsPaused(false);
      setImpulseCount((c) => c + 1);
      setActiveSequence({
        actionId: def.id,
        label: def.label,
        duration: def.duration,
        elapsed: 0,
      });
    },
    [spec]
  );

  const triggerDryFire = useCallback(() => {
    audioEngine.playHammerCock();
    setImpulseCount((c) => c + 1);
    setMechanical((prev) => ({
      ...prev,
      triggerPull: 1,
      hammerCocked: 0,
      cylinderIndex:
        spec.mechanism === 'revolver'
          ? (prev.cylinderIndex + 1) % 6
          : prev.cylinderIndex,
    }));
    setTimeout(() => {
      setMechanical((prev) => ({ ...prev, triggerPull: 0 }));
    }, 140);
  }, [spec.mechanism]);

  const togglePause = useCallback(() => {
    setIsPaused((p) => !p);
  }, []);

  const replayLast = useCallback(() => {
    if (lastActionId) {
      triggerAnimation(lastActionId);
    } else if (spec.animations[0]) {
      triggerAnimation(spec.animations[0].id);
    }
  }, [lastActionId, spec.animations, triggerAnimation]);

  const resetMechanical = useCallback(() => {
    setActiveSequence(null);
    setIsPaused(false);
    firedMarkersRef.current.clear();
    audioEngine.playUiClick();
    setMechanical(createInitialMechanicalState(spec));
  }, [spec]);

  const toggleChamberSlot = useCallback(
    (index: number) => {
      if (spec.mechanism === 'revolver') {
        audioEngine.playCartridgeTick(index);
        setMechanical((prev) => {
          const next = [...prev.cylinderChambers];
          next[index] = !next[index];
          return {
            ...prev,
            cylinderChambers: next,
            magRounds: next.filter(Boolean).length,
          };
        });
      }
    },
    [spec.mechanism]
  );

  const setMagCount = useCallback(
    (count: number) => {
      const clamped = Math.max(0, Math.min(spec.capacity, count));
      audioEngine.playCartridgeTick(clamped);
      setMechanical((prev) => ({
        ...prev,
        magRounds: clamped,
        cylinderChambers:
          spec.mechanism === 'revolver'
            ? Array.from({ length: 6 }, (_, i) => i < clamped)
            : prev.cylinderChambers,
      }));
    },
    [spec.capacity, spec.mechanism]
  );

  const toggleChambered = useCallback(() => {
    if (!spec.hasChamber) return;
    audioEngine.playCartridgeTick(1);
    setMechanical((prev) => ({ ...prev, chambered: !prev.chambered }));
  }, [spec.hasChamber]);

  return {
    mechanical,
    activeSequence,
    lastActionId,
    isPaused,
    playbackSpeed,
    impulseCount,
    setPlaybackSpeed,
    triggerAnimation,
    triggerDryFire,
    togglePause,
    replayLast,
    resetMechanical,
    toggleChamberSlot,
    setMagCount,
    toggleChambered,
  };
}
