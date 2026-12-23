'use client';

import React from 'react';
import {
  Camera,
  Compass,
  Eye,
  Layers,
  Palette,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import {
  CameraPresetId,
  ControlTab,
  CustomizationState,
  FinishColor,
  FirearmSpec,
  MechanicalState,
} from '@/types/firearm';
import { ActiveSequence } from '@/hooks/useFirearmAnimator';
import {
  FINISH_PALETTES,
  GRIP_OPTIONS,
  SHEEN_OPTIONS,
} from '@/lib/materials';
import { AmmoVisualizer } from './AmmoVisualizer';

interface ControlsPanelProps {
  spec: FirearmSpec;
  activeTab: ControlTab;
  onChangeTab: (tab: ControlTab) => void;
  selectedComponentId: string | null;
  isolatedComponentId: string | null;
  onSelectComponent: (id: string) => void;
  onToggleIsolate: (id: string) => void;
  customization: CustomizationState;
  onChangeCustomization: (next: CustomizationState) => void;
  mechanical: MechanicalState;
  activeSequence: ActiveSequence | null;
  isPaused: boolean;
  playbackSpeed: 0.25 | 0.5 | 1;
  onSetPlaybackSpeed: (s: 0.25 | 0.5 | 1) => void;
  onTriggerAnimation: (actionId: string) => void;
  onTogglePause: () => void;
  onReplayLast: () => void;
  onResetMechanical: () => void;
  onSetMagCount: (count: number) => void;
  onToggleChamberSlot: (index: number) => void;
  onToggleChambered: () => void;
  activeCameraPreset: CameraPresetId;
  onSelectCameraPreset: (id: CameraPresetId) => void;
  showHotspots: boolean;
  onToggleHotspots: () => void;
  exploded: boolean;
  onToggleExploded: () => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  turntable: boolean;
  onToggleTurntable: () => void;
}

const TABS: { id: ControlTab; label: string; icon: React.ReactNode }[] = [
  { id: 'explore', label: 'Explore', icon: <Compass className="h-3.5 w-3.5" /> },
  {
    id: 'components',
    label: 'Parts',
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  { id: 'animations', label: 'Motion', icon: <Play className="h-3.5 w-3.5" /> },
  {
    id: 'customization',
    label: 'Finish',
    icon: <Palette className="h-3.5 w-3.5" />,
  },
  { id: 'inspection', label: 'Inspect', icon: <Eye className="h-3.5 w-3.5" /> },
];

export function ControlsPanel({
  spec,
  activeTab,
  onChangeTab,
  selectedComponentId,
  isolatedComponentId,
  onSelectComponent,
  onToggleIsolate,
  customization,
  onChangeCustomization,
  mechanical,
  activeSequence,
  isPaused,
  playbackSpeed,
  onSetPlaybackSpeed,
  onTriggerAnimation,
  onTogglePause,
  onReplayLast,
  onResetMechanical,
  onSetMagCount,
  onToggleChamberSlot,
  onToggleChambered,
  activeCameraPreset,
  onSelectCameraPreset,
  showHotspots,
  onToggleHotspots,
  exploded,
  onToggleExploded,
  wireframe,
  onToggleWireframe,
  turntable,
  onToggleTurntable,
}: ControlsPanelProps) {
  const selectedComp = spec.components.find((c) => c.id === selectedComponentId);
  const currentPalette = FINISH_PALETTES[customization.finish];

  return (
    <aside className="flex h-72 shrink-0 flex-col border-t border-zinc-800/90 bg-zinc-950/85 backdrop-blur-md lg:h-full lg:w-80 lg:border-l lg:border-t-0">
      {/* Category Tabs */}
      <nav
        aria-label="Control categories"
        className="grid grid-cols-5 border-b border-zinc-800/90 bg-zinc-950 px-1.5 pt-1.5"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`flex flex-col items-center gap-1 border-b-2 px-1 py-2 text-[10px] font-medium tracking-wide transition-colors ${
                isActive
                  ? 'border-orange-500 text-orange-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Contextual Tab Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* EXPLORE TAB */}
        {activeTab === 'explore' && (
          <>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-widest text-orange-400">
                  Model {spec.index}
                </span>
                <span className="rounded border border-zinc-700/80 bg-zinc-800/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                  {spec.caliberLabel}
                </span>
              </div>
              <h2 className="text-sm font-semibold text-zinc-100">
                {spec.name}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {spec.tagline}
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Stage Toggles
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleHotspots}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    showHotspots
                      ? 'border-orange-500/50 bg-orange-500/10 text-orange-300'
                      : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  Hotspots: {showHotspots ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onToggleExploded}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    exploded
                      ? 'border-orange-500/50 bg-orange-500/10 text-orange-300'
                      : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  Exploded: {exploded ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Quick Mechanical Demo
              </p>
              <div className="space-y-1.5">
                {spec.animations.slice(0, 3).map((anim) => (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onTriggerAnimation(anim.id)}
                    className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-left text-xs font-medium text-zinc-200 transition-colors hover:border-orange-500/40 hover:bg-zinc-900"
                  >
                    <span>{anim.label}</span>
                    <Play className="h-3 w-3 text-orange-400" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Camera Angles
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.values(spec.cameraPresets).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectCameraPreset(preset.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      activeCameraPreset === preset.id
                        ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                        : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* COMPONENTS TAB */}
        {activeTab === 'components' && (
          <>
            {selectedComp ? (
              <div className="rounded-xl border border-orange-500/40 bg-zinc-900/80 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-400">
                      Selected Component
                    </p>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      {selectedComp.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleIsolate(selectedComp.id)}
                    className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                      isolatedComponentId === selectedComp.id
                        ? 'border-orange-500 bg-orange-500 text-zinc-950'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {isolatedComponentId === selectedComp.id
                      ? 'Show All'
                      : 'Isolate'}
                  </button>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  {selectedComp.description}
                </p>
                <p className="mt-2 font-mono text-[10px] text-zinc-500">
                  Material: {selectedComp.materialNote}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/30 p-3 text-xs text-zinc-500">
                Click any 3D component or select from the list below to focus
                and inspect.
              </div>
            )}

            <div className="space-y-1.5">
              {spec.components.map((comp) => {
                const isSelected = selectedComponentId === comp.id;
                return (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => onSelectComponent(comp.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-orange-500/60 bg-orange-500/10 text-zinc-100'
                        : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-medium">{comp.name}</p>
                      <p className="text-[10px] text-zinc-500">
                        {comp.materialNote}
                      </p>
                    </div>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isSelected ? 'bg-orange-400' : 'bg-zinc-700'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* ANIMATIONS TAB */}
        {activeTab === 'animations' && (
          <>
            {/* Transport & Slow-Motion Bar */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Playback
                </span>
                <div className="flex items-center gap-1">
                  {([0.25, 0.5, 1] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onSetPlaybackSpeed(spd)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                        playbackSpeed === spd
                          ? 'bg-orange-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePause}
                  disabled={!activeSequence}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700 disabled:opacity-40"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3 w-3 text-orange-400" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onReplayLast}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Replay</span>
                </button>
                <button
                  type="button"
                  onClick={onResetMechanical}
                  className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-orange-500/40 hover:text-orange-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              {activeSequence && (
                <div className="mt-2.5">
                  <div className="mb-1 flex justify-between text-[10px] text-zinc-400">
                    <span>{activeSequence.label}</span>
                    <span className="font-mono">
                      {Math.round(
                        (activeSequence.elapsed / activeSequence.duration) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full bg-orange-500 transition-all duration-75"
                      style={{
                        width: `${Math.min(
                          100,
                          (activeSequence.elapsed / activeSequence.duration) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Mechanical Sequences */}
            <div className="space-y-1.5">
              {spec.animations.map((anim) => {
                const isRunning = activeSequence?.actionId === anim.id;
                return (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onTriggerAnimation(anim.id)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                      isRunning
                        ? 'border-orange-500/70 bg-orange-500/15'
                        : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-100">
                        {anim.label}
                      </span>
                      <Play className="h-3 w-3 text-orange-400" />
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {anim.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Fictional Ammunition Visualization */}
            <AmmoVisualizer
              spec={spec}
              mechanical={mechanical}
              onSetMagCount={onSetMagCount}
              onToggleChamberSlot={onToggleChamberSlot}
              onToggleChambered={onToggleChambered}
            />
          </>
        )}

        {/* CUSTOMIZATION TAB */}
        {activeTab === 'customization' && (
          <>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Receiver & Slide Finish
              </p>
              <div className="space-y-1.5">
                {(Object.keys(FINISH_PALETTES) as FinishColor[]).map((key) => {
                  const pal = FINISH_PALETTES[key];
                  const active = customization.finish === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        onChangeCustomization({ ...customization, finish: key })
                      }
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-orange-500/60 bg-orange-500/10 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-4 w-4 rounded-full border border-white/20 shadow-inner"
                          style={{ backgroundColor: pal.swatch }}
                        />
                        <span className="text-xs font-medium">{pal.label}</span>
                      </div>
                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Grip Texture
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {GRIP_OPTIONS.map((g) => {
                  const active = customization.grip === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        onChangeCustomization({ ...customization, grip: g.id })
                      }
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'border-orange-500/60 bg-orange-500/10 text-orange-300'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <span>{g.label}</span>
                      <span
                        className="h-3 w-3 rounded-sm border border-white/15"
                        style={{ backgroundColor: g.color }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Surface Sheen
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {SHEEN_OPTIONS.map((s) => {
                  const active = customization.sheen === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onChangeCustomization({ ...customization, sheen: s.id })
                      }
                      className={`rounded-lg border py-1.5 text-center text-xs font-medium transition-colors ${
                        active
                          ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                          : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* INSPECTION TAB */}
        {activeTab === 'inspection' && (
          <>
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <Camera className="h-3.5 w-3.5" />
                <span>Inspection Views</span>
              </p>
              <div className="space-y-1.5">
                {Object.values(spec.cameraPresets).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectCameraPreset(preset.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      activeCameraPreset === preset.id
                        ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                        : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <span>{preset.label}</span>
                    {activeCameraPreset === preset.id && (
                      <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Inspection Modes</span>
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onToggleTurntable}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    turntable
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                      : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <span>Studio Turntable</span>
                  <span>{turntable ? 'Active' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleWireframe}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    wireframe
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                      : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <span>Wireframe Geometry</span>
                  <span>{wireframe ? 'Active' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleExploded}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    exploded
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                      : 'border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  <span>Exploded Assembly</span>
                  <span>{exploded ? 'Active' : 'Off'}</span>
                </button>
              </div>
            </div>

            {/* Material PBR Readout */}
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Material Inspection
              </p>
              <div className="space-y-1.5 font-mono text-[11px] text-zinc-400">
                <div className="flex justify-between">
                  <span>Finish</span>
                  <span className="text-zinc-200">{currentPalette.label}</span>
                </div>
                <div className="flex justify-between">
                  <span>Metalness</span>
                  <span className="text-zinc-200">
                    {currentPalette.metalness.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Base Roughness</span>
                  <span className="text-zinc-200">
                    {currentPalette.baseRoughness.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Sheen</span>
                  <span className="capitalize text-zinc-200">
                    {customization.sheen}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
