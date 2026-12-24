'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  FlipHorizontal2,
  Hand,
  Lock,
  Repeat,
  Settings,
  Shield,
  Sliders,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEFAULT_CALIBRATION, loadCalibration, saveCalibration } from '@/data/arCalibration';
import { AudioSettings } from '@/types/firearm';
import type { ARCalibration } from '@/types/ar';
import {
  otherWeapon,
  type WeaponCalibrations,
  type WeaponCommand,
  type WeaponHud,
  type WeaponId,
  WEAPONS,
  weaponStatus,
} from '@/weapons';
import { emptyPistolReadout } from '@/weapons/pistol/hud';
import { emptyShotgunReadout } from '@/weapons/shotgun/hud';
import { initialPistol } from '@/weapons/pistol/machine';
import { audioEngine } from '@/lib/audio';
import { useMediaPipeHands } from '@/hooks/useMediaPipeHands';
import { PistolARStage } from './ar/PistolARStage';
import { WelcomeOverlay } from './ar/WelcomeOverlay';
import { DiagnosticsPanel } from './ar/DiagnosticsPanel';
import { CalibrationPopover } from './ar/CalibrationPopover';

export function FirelabApp() {
  const [audio, setAudio] = useState<AudioSettings>({
    enabled: true,
    masterVolume: 0.85,
    mechanicalVolume: 0.92,
    uiVolume: 0.35,
  });

  const [weapon, setWeapon] = useState<WeaponId>('pistol');
  const [calibrations, setCalibrations] = useState<WeaponCalibrations>({
    pistol: DEFAULT_CALIBRATION,
    shotgun: DEFAULT_CALIBRATION,
  });
  useEffect(
    () =>
      setCalibrations({ pistol: loadCalibration('pistol'), shotgun: loadCalibration('shotgun') }),
    []
  );

  const [occlusion, setOcclusion] = useState(true);
  const [safetyOn, setSafetyOn] = useState(false);
  const commandsRef = useRef<WeaponCommand[]>([]);
  const pistolReadoutRef = useRef(emptyPistolReadout());
  const shotgunReadoutRef = useRef(emptyShotgunReadout());
  const readoutRefs = useMemo(
    () => ({ pistol: pistolReadoutRef, shotgun: shotgunReadoutRef }),
    []
  );
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const renderFpsRef = useRef(0);
  const [panel, setPanel] = useState<'settings' | 'calibration' | null>(null);
  const [uiVisible, setUiVisible] = useState(true);

  const [hud, setHud] = useState<WeaponHud>({
    weapon: 'pistol',
    moveCloser: false,
    mode: 'holstered',
    rounds: initialPistol().magazine,
    chambered: true,
    slideLocked: false,
    holdingMag: false,
    safetyOn: false,
    clutched: false,
    gunHand: false,
  });

  const hands = useMediaPipeHands(true, weapon === 'shotgun');
  const { startCamera } = hands;

  useEffect(() => audioEngine.updateSettings(audio), [audio]);
  useEffect(() => {
    startCamera();
  }, [startCamera]);

  const updateCalibration = useCallback(
    (next: ARCalibration) => {
      setCalibrations((all) => ({ ...all, [weapon]: next }));
      saveCalibration(weapon, next);
    },
    [weapon]
  );

  const switchTo = useCallback(
    (next: WeaponId) => {
      if (next === weapon) return;
      audioEngine.playUiSelect();
      // Keys already queued were meant for the weapon being put away
      commandsRef.current = [];
      setWeapon(next);
    },
    [weapon]
  );

  const toggleSafety = useCallback(() => {
    audioEngine.playSlideLock();
    setSafetyOn((s) => !s);
  }, []);

  const handleHudChange = useCallback((next: WeaponHud) => {
    setHud((prev) => {
      const before = prev as unknown as Record<string, unknown>;
      return Object.entries(next).every(([k, v]) => before[k] === v) ? prev : next;
    });
  }, []);

  // 1 / 2 = weapon, S = safety, L = hand lock, D = debug, plus a stand-in for every gesture (each weapon's keys)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Leave browser shortcuts such as Cmd+R, and form controls, alone
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const k = e.key.toLowerCase();
      if (k === ' ') e.preventDefault();
      if (e.repeat) return;
      // Browsers stay silent until a key or click
      audioEngine.unlock();
      const command = WEAPONS[weapon].keys[k];
      if (command) commandsRef.current.push(command);
      else if (k === '1') switchTo('pistol');
      else if (k === '2') switchTo('shotgun');
      else if (k === 's') toggleSafety();
      else if (k === 'l') {
        audioEngine.playUiClick();
        hands.setHandLocked((v) => !v);
      } else if (k === 'd') {
        setShowDiagnostics((v) => !v);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      // Also stops Space from pressing a focused button
      if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement))
        e.preventDefault();
      commandsRef.current.push('triggerUp');
    };
    const onBlur = () => commandsRef.current.push('triggerUp');
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [toggleSafety, hands, weapon, switchTo]);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = useCallback(() => {
    audioEngine.unlock();
    setUiVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setUiVisible(false), 3000);
  }, []);
  useEffect(() => {
    wake();
  }, [wake]);

  const showUi = uiVisible || panel !== null;
  const granted = hands.permissionState === 'granted';
  const failed = ['denied', 'unavailable', 'error'].includes(
    hands.permissionState
  );

  const statusText = weaponStatus(hud);

  return (
    <div
      className={`relative h-dvh w-screen overflow-hidden bg-black text-zinc-100 ${
        showUi ? '' : 'cursor-none'
      }`}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <PistolARStage
        weapon={weapon}
        videoRef={hands.videoRef}
        pictureRef={hands.pictureRef}
        pictureTimeRef={hands.pictureTimeRef}
        mirror={hands.mirror}
        calibrations={calibrations}
        occlusion={occlusion}
        debug={showDiagnostics}
        renderFpsRef={renderFpsRef}
        safetyOn={safetyOn}
        commandsRef={commandsRef}
        readoutRefs={readoutRefs}
        gunRef={hands.gunRef}
        supportRef={hands.supportRef}
        gunAlphaRef={hands.gunAlphaRef}
        supportAlphaRef={hands.supportAlphaRef}
        bodyLinkRef={hands.bodyRef}
        onHudChange={handleHudChange}
      />

      {failed && (
        <div className="absolute inset-0 z-40">
          <WelcomeOverlay
            permissionState={hands.permissionState}
            errorMessage={hands.errorMessage}
            onStartCamera={() => startCamera()}
          />
        </div>
      )}

      {!granted && !failed && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="h-2 w-2 animate-ping rounded-full bg-orange-500" />
            Allow camera access to begin
          </div>
        </div>
      )}

      {granted && (!hands.modelReady || !hud.gunHand) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex justify-center">
          <div className="flex items-center gap-2 rounded-full bg-black/50 px-4 py-2 text-xs text-zinc-200 backdrop-blur-md">
            <Hand className="h-3.5 w-3.5 text-orange-400" />
            {hands.errorMessage
              ? hands.errorMessage
              : !hands.modelReady
                ? 'Loading hand tracking…'
                : hands.handLocked
                  ? `Raise your ${hands.gunHandPref.toLowerCase()} hand (locked), or move closer`
                  : 'Raise your hand in front of the camera, or move closer'}
          </div>
        </div>
      )}

      {granted && hud.gunHand && hud.moveCloser && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex justify-center">
          <div className="flex items-center gap-2 rounded-full bg-orange-500/80 px-5 py-2.5 text-base font-semibold text-black backdrop-blur-md">
            <Hand className="h-5 w-5" />
            Move closer · trigger finger not clear
          </div>
        </div>
      )}

      {/* Outside the auto-hiding HUD: both hands are busy while testing */}
      {showDiagnostics && (
        <div className="absolute left-4 top-14 z-20">
          <DiagnosticsPanel
            diagnostics={hands.diagnostics}
            hud={hud}
            renderFpsRef={renderFpsRef}
            readoutRefs={readoutRefs}
            syncPicture={hands.syncPicture}
            onSyncPicture={hands.setSyncPicture}
            recordInfo={() => ({
              videoAspect:
                (hands.videoRef.current?.videoWidth || 16) /
                (hands.videoRef.current?.videoHeight || 9),
              preferred: hands.gunHandPref,
              weapon,
            })}
            onClose={() => setShowDiagnostics(false)}
          />
        </div>
      )}

      {/* Minimal Auto-Hiding HUD */}
      <div
        className={`transition-opacity duration-400 ${
          showUi ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="absolute left-4 top-4 z-20 flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5 rounded-full bg-black/50 px-3 py-1 backdrop-blur-md">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                safetyOn
                  ? 'bg-red-500'
                  : hud.gunHand
                    ? 'bg-emerald-400'
                    : 'bg-orange-400'
              }`}
            />
            <span className="text-[11px] font-semibold tracking-[0.16em]">
              {WEAPONS[weapon].name}
            </span>
            <span className="font-mono text-[10px] text-zinc-300">
              {statusText}
            </span>
            {hud.clutched && (
              <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-orange-300">
                TWO-HAND
              </span>
            )}
          </div>
        </div>

        <div className="absolute right-4 top-4 z-20 flex items-center gap-1.5">
          {/* Weapon switch */}
          <button
            type="button"
            onClick={() => switchTo(otherWeapon(weapon))}
            title="Switch weapon (1: pistol, 2: shotgun)"
            className="flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1.5 text-[11px] font-medium text-zinc-300 backdrop-blur-md transition-colors hover:bg-black/75"
          >
            <Repeat className="h-3 w-3" />
            <span>{WEAPONS[otherWeapon(weapon)].short}</span>
          </button>

          {/* Hand Lock Toggle */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              hands.setHandLocked((v) => !v);
            }}
            title="Lock weapon strictly to chosen hand (L)"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors ${
              hands.handLocked
                ? 'bg-orange-500/25 text-orange-300 ring-1 ring-orange-500/50'
                : 'bg-black/50 text-zinc-300 hover:bg-black/75'
            }`}
          >
            {hands.handLocked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Unlock className="h-3 w-3" />
            )}
            <span>
              {hands.handLocked ? `Locked · ${hands.gunHandPref[0]}` : 'Free'}
            </span>
          </button>

          {/* Tang Safety Toggle */}
          <button
            type="button"
            onClick={toggleSafety}
            title="Toggle Tang Safety (S)"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors ${
              safetyOn
                ? 'bg-red-500/25 text-red-300 ring-1 ring-red-500/50'
                : 'bg-black/50 text-zinc-300 hover:bg-black/75'
            }`}
          >
            <Shield className="h-3 w-3" />
            <span>{safetyOn ? 'SAFE' : 'FIRE'}</span>
          </button>

          {/* Settings */}
          <div className="relative">
            <button
              type="button"
              aria-label="Settings"
              onClick={() => setPanel((p) => (p ? null : 'settings'))}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 backdrop-blur-md hover:bg-black/75"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {panel === 'settings' && (
              <div className="absolute right-0 top-10 w-64 space-y-1 rounded-xl border border-zinc-800 bg-zinc-950/90 p-2 text-xs shadow-2xl backdrop-blur-md">
                <button
                  type="button"
                  onClick={() =>
                    hands.setGunHandPref(
                      hands.gunHandPref === 'Right' ? 'Left' : 'Right'
                    )
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Hand className="h-3.5 w-3.5 text-orange-400" />
                    Locked Hand
                  </span>
                  <span className="font-mono text-[10px] text-zinc-300">
                    {hands.gunHandPref}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => hands.setMirror(!hands.mirror)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <FlipHorizontal2 className="h-3.5 w-3.5 text-orange-400" />
                    Mirror
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {hands.mirror ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOcclusion((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Hand className="h-3.5 w-3.5 text-orange-400" />
                    Finger Occlusion
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {occlusion ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAudio((a) => ({ ...a, enabled: !a.enabled }))
                  }
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    {audio.enabled ? (
                      <Volume2 className="h-3.5 w-3.5 text-orange-400" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
                    )}
                    Sound
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {audio.enabled ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-orange-400" />
                    Debug overlay (D)
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {showDiagnostics ? 'ON' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPanel('calibration')}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 hover:bg-zinc-900"
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="h-3.5 w-3.5 text-orange-400" />
                    Align to Hand
                  </span>
                  <span className="text-zinc-500">›</span>
                </button>
                {hands.devices.length > 1 && (
                  <select
                    aria-label="Camera"
                    value={hands.selectedDeviceId}
                    onChange={(e) => startCamera(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[11px]"
                  >
                    {hands.devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
                <div className="border-t border-zinc-800/80 px-2.5 pt-2 text-[10px] leading-relaxed text-zinc-500">
                  1 / 2: Weapon · S: Safety · L: Hand lock · D: Debug · {WEAPONS[weapon].help}
                </div>
              </div>
            )}

            {panel === 'calibration' && (
              <div className="absolute right-0 top-10">
                <CalibrationPopover
                  modelName={WEAPONS[weapon].model}
                  calibration={calibrations[weapon]}
                  onChange={updateCalibration}
                  onReset={() =>
                    updateCalibration({ ...DEFAULT_CALIBRATION })
                  }
                  onClose={() => setPanel(null)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
