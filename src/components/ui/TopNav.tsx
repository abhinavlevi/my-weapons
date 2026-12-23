'use client';

import React, { useState } from 'react';
import {
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioSettings, QualityPreset } from '@/types/firearm';

interface TopNavProps {
  audio: AudioSettings;
  onUpdateAudio: (next: AudioSettings) => void;
  quality: QualityPreset;
  onChangeQuality: (q: QualityPreset) => void;
  onResetExperience: () => void;
}

export function TopNav({
  audio,
  onUpdateAudio,
  quality,
  onChangeQuality,
  onResetExperience,
}: TopNavProps) {
  const [openMenu, setOpenMenu] = useState<'audio' | 'quality' | null>(null);

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-zinc-800/90 bg-zinc-950/90 px-4 backdrop-blur-md">
      {/* Brand + Model Count */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-orange-500/40 bg-orange-500/10">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 text-orange-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="12" cy="12" r="7" />
              <line x1="12" y1="2" x2="12" y2="6" />
              <line x1="12" y1="18" x2="12" y2="22" />
              <line x1="2" y1="12" x2="6" y2="12" />
              <line x1="18" y1="12" x2="22" y2="12" />
              <circle cx="12" cy="12" r="1.5" fill="currentColor" />
            </svg>
          </div>
          <span className="text-sm font-semibold tracking-[0.18em] text-zinc-100">
            FIRELAB
          </span>
        </div>

        <span className="hidden h-4 w-px bg-zinc-800 sm:inline-block" />

        <span className="hidden rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-widest text-zinc-400 sm:inline-block">
          05 MODELS
        </span>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2">
        {/* Sound Toggle & Volume Popover */}
        <div className="relative">
          <div className="flex items-center overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/90">
            <button
              type="button"
              onClick={() =>
                onUpdateAudio({ ...audio, enabled: !audio.enabled })
              }
              title={audio.enabled ? 'Mute audio' : 'Enable audio'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              {audio.enabled ? (
                <Volume2 className="h-3.5 w-3.5 text-orange-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span className="hidden sm:inline">
                {audio.enabled ? 'Sound' : 'Muted'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setOpenMenu((m) => (m === 'audio' ? null : 'audio'))
              }
              aria-label="Volume mixer"
              className="border-l border-zinc-800 px-2 py-1.5 text-[10px] text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
            >
              ▾
            </button>
          </div>

          {openMenu === 'audio' && (
            <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-zinc-800 bg-zinc-900/95 p-3.5 shadow-2xl backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">
                  Audio Mixer
                </span>
                <button
                  type="button"
                  onClick={() => setOpenMenu(null)}
                  className="text-xs text-zinc-500 hover:text-zinc-300"
                >
                  Close
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <label htmlFor="vol-master">Master Volume</label>
                    <span className="font-mono text-zinc-300">
                      {Math.round(audio.masterVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="vol-master"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audio.masterVolume}
                    onChange={(e) =>
                      onUpdateAudio({
                        ...audio,
                        masterVolume: parseFloat(e.target.value),
                      })
                    }
                    className="firelab-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <label htmlFor="vol-mech">Mechanical</label>
                    <span className="font-mono text-zinc-300">
                      {Math.round(audio.mechanicalVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="vol-mech"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audio.mechanicalVolume}
                    onChange={(e) =>
                      onUpdateAudio({
                        ...audio,
                        mechanicalVolume: parseFloat(e.target.value),
                      })
                    }
                    className="firelab-slider w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <label htmlFor="vol-ui">UI Feedback</label>
                    <span className="font-mono text-zinc-300">
                      {Math.round(audio.uiVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="vol-ui"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audio.uiVolume}
                    onChange={(e) =>
                      onUpdateAudio({
                        ...audio,
                        uiVolume: parseFloat(e.target.value),
                      })
                    }
                    className="firelab-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Quality Preset */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((m) => (m === 'quality' ? null : 'quality'))
            }
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden capitalize sm:inline">{quality}</span>
          </button>

          {openMenu === 'quality' && (
            <div className="absolute right-0 top-11 z-50 w-48 rounded-xl border border-zinc-800 bg-zinc-900/95 p-2 shadow-2xl backdrop-blur-md">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Render Quality
              </p>
              {(['low', 'medium', 'high'] as QualityPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChangeQuality(preset);
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs capitalize transition-colors ${
                    quality === preset
                      ? 'bg-orange-500/15 text-orange-300'
                      : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <span>{preset}</span>
                  {quality === preset && (
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Reset Experience */}
        <button
          type="button"
          onClick={onResetExperience}
          title="Reset camera, animations, and finishes"
          className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-orange-500/40 hover:bg-orange-500/10 hover:text-orange-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>
    </header>
  );
}
