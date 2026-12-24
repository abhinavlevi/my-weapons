'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  FlipHorizontal2,
  Hand,
  HelpCircle,
  Lock,
  Settings,
  Share2,
  Shield,
  Sliders,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_CALIBRATION,
  loadCalibration,
  saveCalibration,
} from '@/data/arCalibration';
import { AudioSettings } from '@/types/firearm';
import type { ARCalibration } from '@/types/ar';
import {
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
import { SharePopover } from './ar/SharePopover';
import { HelpPopover } from './ar/HelpPopover';

const WEAPON_LIST: WeaponId[] = ['pistol', 'shotgun'];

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
      setCalibrations({
        pistol: loadCalibration('pistol'),
        shotgun: loadCalibration('shotgun'),
      }),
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
  const [panel, setPanel] = useState<
    'settings' | 'calibration' | 'share' | 'help' | null
  >(null);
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
      return Object.entries(next).every(([k, v]) => before[k] === v)
        ? prev
        : next;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      const k = e.key.toLowerCase();
      if (k === ' ') e.preventDefault();
      if (e.repeat) return;
      audioEngine.unlock();
      const command = WEAPONS[weapon].keys[k];
      if (command) commandsRef.current.push(command);
      else if (k === '1') switchTo('pistol');
      else if (k === '2') switchTo('shotgun');
      else if (k === 's') toggleSafety();
      else if (k === 'h') setPanel((p) => (p === 'help' ? null : 'help'));
      else if (k === 'l') {
        audioEngine.playUiClick();
        hands.setHandLocked((v) => !v);
      } else if (k === 'd') {
        setShowDiagnostics((v) => !v);
      } else if (k === 'escape') {
        setPanel(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      if (
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement
        )
      )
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
    hideTimer.current = setTimeout(() => setUiVisible(false), 3200);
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
    <main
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
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#0b0d10]">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-orange-500" />
          </div>
          <p className="text-xs font-medium tracking-wide text-zinc-300">
            Allow camera access to enter FIRELAB AR
          </p>
          <p className="text-[11px] text-zinc-500">
            100% local in-browser tracking · nothing is recorded
          </p>
        </div>
      )}

      {granted && (!hands.modelReady || !hud.gunHand) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex justify-center px-4">
          <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-zinc-950/70 px-4 py-2 text-xs text-zinc-200 shadow-2xl backdrop-blur-xl">
            <Hand className="h-3.5 w-3.5 text-orange-400" />
            <span>
              {hands.errorMessage
                ? hands.errorMessage
                : !hands.modelReady
                  ? 'Initializing hand tracking…'
                  : hands.handLocked
                    ? `Raise your ${hands.gunHandPref.toLowerCase()} hand in view`
                    : 'Raise your hand in front of the camera'}
            </span>
          </div>
        </div>
      )}

      {granted && hud.gunHand && hud.moveCloser && (
        <div className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full border border-orange-400/50 bg-orange-500/85 px-5 py-2 text-sm font-semibold text-zinc-950 shadow-xl backdrop-blur-md">
            <Hand className="h-4 w-4" />
            <span>Move slightly closer · trigger finger not clear</span>
          </div>
        </div>
      )}

      {/* Diagnostics Panel (stays visible even when HUD fades) */}
      {showDiagnostics && (
        <div className="absolute left-4 top-16 z-20">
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

      {/* Auto-Hiding Spatial HUD */}
      <div
        className={`transition-opacity duration-300 ${
          showUi ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Top-Left Brand + Live Weapon Readout */}
        <div className="absolute left-4 top-4 z-20 flex items-center gap-2.5 rounded-full border border-white/10 bg-zinc-950/65 px-3.5 py-1.5 shadow-xl backdrop-blur-xl">
          <span
            className={`h-2 w-2 rounded-full ${
              safetyOn
                ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]'
                : hud.gunHand
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : 'bg-orange-400'
            }`}
          />
          <span className="text-[11px] font-semibold tracking-[0.18em] text-zinc-100">
            {WEAPONS[weapon].name}
          </span>
          <span className="h-3.5 w-px bg-white/15" />
          <span className="font-mono text-[11px] font-medium text-zinc-200">
            {statusText}
          </span>
          {hud.clutched && (
            <span className="rounded-full bg-orange-500/20 px-2 py-0.5 font-mono text-[9px] font-semibold text-orange-300 ring-1 ring-orange-500/40">
              2H
            </span>
          )}
        </div>

        {/* Top-Right Controls Cluster */}
        <div className="absolute right-4 top-4 z-20 flex items-center gap-1.5">
          {/* Hand Lock */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              hands.setHandLocked((v) => !v);
            }}
            title="Lock weapon strictly to chosen hand (L)"
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-lg backdrop-blur-xl transition-all ${
              hands.handLocked
                ? 'border-orange-500/50 bg-orange-500/20 text-orange-200'
                : 'border-white/10 bg-zinc-950/65 text-zinc-300 hover:bg-zinc-900/80'
            }`}
          >
            {hands.handLocked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Unlock className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">
              {hands.handLocked ? `Lock · ${hands.gunHandPref[0]}` : 'Free'}
            </span>
          </button>

          {/* Tang Safety */}
          <button
            type="button"
            onClick={toggleSafety}
            title="Toggle Safety (S)"
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-lg backdrop-blur-xl transition-all ${
              safetyOn
                ? 'border-red-500/50 bg-red-500/25 text-red-200'
                : 'border-white/10 bg-zinc-950/65 text-zinc-300 hover:bg-zinc-900/80'
            }`}
          >
            <Shield className="h-3 w-3" />
            <span>{safetyOn ? 'SAFE' : 'FIRE'}</span>
          </button>

          {/* Help / Gesture Guide */}
          <div className="relative">
            <button
              type="button"
              aria-label="Controls guide"
              title="Controls & Gestures (H)"
              onClick={() => {
                audioEngine.playUiClick();
                setPanel((p) => (p === 'help' ? null : 'help'));
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-lg backdrop-blur-xl transition-all ${
                panel === 'help'
                  ? 'border-orange-500/50 bg-orange-500/20 text-orange-300'
                  : 'border-white/10 bg-zinc-950/65 text-zinc-200 hover:bg-zinc-900/80'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
            {panel === 'help' && (
              <div className="absolute right-0 top-10">
                <HelpPopover
                  weapon={weapon}
                  helpText={WEAPONS[weapon].help}
                  onClose={() => setPanel(null)}
                />
              </div>
            )}
          </div>

          {/* Share */}
          <div className="relative">
            <button
              type="button"
              aria-label="Share FIRELAB AR"
              title="Share FIRELAB AR"
              onClick={() => {
                audioEngine.playUiClick();
                setPanel((p) => (p === 'share' ? null : 'share'));
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-lg backdrop-blur-xl transition-all ${
                panel === 'share'
                  ? 'border-orange-500/50 bg-orange-500/20 text-orange-300'
                  : 'border-white/10 bg-zinc-950/65 text-zinc-200 hover:bg-zinc-900/80'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" />
            </button>
            {panel === 'share' && (
              <div className="absolute right-0 top-10">
                <SharePopover
                  weaponName={WEAPONS[weapon].model}
                  onClose={() => setPanel(null)}
                />
              </div>
            )}
          </div>

          {/* Settings */}
          <div className="relative">
            <button
              type="button"
              aria-label="Settings"
              title="Settings"
              onClick={() => {
                audioEngine.playUiClick();
                setPanel((p) => (p === 'settings' ? null : 'settings'));
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full border shadow-lg backdrop-blur-xl transition-all ${
                panel === 'settings' || panel === 'calibration'
                  ? 'border-orange-500/50 bg-orange-500/20 text-orange-300'
                  : 'border-white/10 bg-zinc-950/65 text-zinc-200 hover:bg-zinc-900/80'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {panel === 'settings' && (
              <div className="absolute right-0 top-10 w-64 space-y-1 rounded-2xl border border-zinc-800/90 bg-zinc-950/92 p-2.5 text-xs shadow-2xl backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() =>
                    hands.setGunHandPref(
                      hands.gunHandPref === 'Right' ? 'Left' : 'Right'
                    )
                  }
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-zinc-900"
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
                    className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px]"
                  >
                    {hands.devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {panel === 'calibration' && (
              <div className="absolute right-0 top-10">
                <CalibrationPopover
                  modelName={WEAPONS[weapon].model}
                  calibration={calibrations[weapon]}
                  onChange={updateCalibration}
                  onReset={() => updateCalibration({ ...DEFAULT_CALIBRATION })}
                  onClose={() => setPanel(null)}
                />
              </div>
            )}
          </div>
        </div>

        {/* Bottom-Center Segmented Weapon Switcher Dock */}
        <nav
          aria-label="Weapon selector"
          className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-zinc-950/65 p-1 shadow-2xl backdrop-blur-xl"
        >
          {WEAPON_LIST.map((id, idx) => {
            const active = weapon === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTo(id)}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-medium transition-all ${
                  active
                    ? 'bg-orange-500 font-semibold text-zinc-950 shadow-md shadow-orange-500/25'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-zinc-100'
                }`}
              >
                <span className="font-mono text-[10px] opacity-65">
                  0{idx + 1}
                </span>
                <span>{WEAPONS[id].short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </main>
  );
}
