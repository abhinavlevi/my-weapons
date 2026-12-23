'use client';

import React from 'react';
import { FirearmSpec, MechanicalState } from '@/types/firearm';

interface AmmoVisualizerProps {
  spec: FirearmSpec;
  mechanical: MechanicalState;
  onSetMagCount: (count: number) => void;
  onToggleChamberSlot: (index: number) => void;
  onToggleChambered: () => void;
}

export function AmmoVisualizer({
  spec,
  mechanical,
  onSetMagCount,
  onToggleChamberSlot,
  onToggleChambered,
}: AmmoVisualizerProps) {
  const totalLoaded =
    mechanical.magRounds + (spec.hasChamber && mechanical.chambered ? 1 : 0);
  const maxTotal = spec.capacity + (spec.hasChamber ? 1 : 0);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Visual Capacity
          </p>
          <p className="text-xs text-zinc-500">{spec.caliberLabel}</p>
        </div>
        <div className="flex items-baseline gap-1 font-mono">
          <span className="text-xl font-semibold tabular-nums text-orange-400">
            {String(totalLoaded).padStart(2, '0')}
          </span>
          <span className="text-xs text-zinc-500">
            / {String(maxTotal).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* Revolver 6-chamber visual ring */}
      {spec.mechanism === 'revolver' ? (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5">
          <span className="text-[11px] text-zinc-400">Cylinder Chambers</span>
          <div className="flex items-center gap-1.5">
            {mechanical.cylinderChambers.map((filled, idx) => {
              const isIndexed = mechanical.cylinderIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onToggleChamberSlot(idx)}
                  title={`Toggle chamber ${idx + 1}`}
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-mono transition-all ${
                    filled
                      ? 'border-amber-500/80 bg-amber-500/20 text-amber-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-600'
                  } ${isIndexed ? 'ring-2 ring-orange-500 ring-offset-1 ring-offset-zinc-950' : ''}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Chamber State */}
          {spec.hasChamber && (
            <div className="mb-2.5 flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2">
              <span className="text-[11px] text-zinc-400">Chamber State</span>
              <button
                type="button"
                onClick={onToggleChambered}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  mechanical.chambered
                    ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    mechanical.chambered ? 'bg-orange-400' : 'bg-zinc-600'
                  }`}
                />
                {mechanical.chambered ? 'Occupied' : 'Clear'}
              </button>
            </div>
          )}

          {/* Individual Cartridge Slots */}
          <div className="mb-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                {spec.mechanism === 'shotgun'
                  ? 'Tube Magazine Slots'
                  : 'Magazine Slots'}
              </span>
              <span className="font-mono text-zinc-300">
                {mechanical.magRounds}/{spec.capacity}
              </span>
            </div>
            <div className="grid grid-cols-9 gap-1">
              {Array.from({ length: spec.capacity }).map((_, idx) => {
                const active = idx < mechanical.magRounds;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      onSetMagCount(active && idx + 1 === mechanical.magRounds ? idx : idx + 1)
                    }
                    title={`Set capacity to ${idx + 1}`}
                    className={`h-3.5 rounded-[3px] border transition-all ${
                      active
                        ? spec.mechanism === 'shotgun'
                          ? 'border-red-500/70 bg-red-600/80'
                          : 'border-amber-500/70 bg-amber-500/75'
                        : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Quick Empty / Full state transitions */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onSetMagCount(0)}
          className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
        >
          Empty State
        </button>
        <button
          type="button"
          onClick={() => onSetMagCount(spec.capacity)}
          className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-orange-500/40 hover:bg-orange-500/10 hover:text-orange-300"
        >
          Full State
        </button>
      </div>
    </div>
  );
}
