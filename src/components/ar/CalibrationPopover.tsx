'use client';

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { ARCalibration } from '@/types/ar';

interface CalibrationPopoverProps {
  modelName: string;
  calibration: ARCalibration;
  onChange: (next: ARCalibration) => void;
  onReset: () => void;
  onClose: () => void;
}

export function CalibrationPopover({
  modelName,
  calibration,
  onChange,
  onReset,
  onClose,
}: CalibrationPopoverProps) {
  const updateOffset = (idx: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...calibration.offset];
    next[idx] = val;
    onChange({ ...calibration, offset: next });
  };

  const updateRot = (idx: 0 | 1 | 2, val: number) => {
    const next: [number, number, number] = [...calibration.rotationOffset];
    next[idx] = val;
    onChange({ ...calibration, rotationOffset: next });
  };

  return (
    <div className="w-72 rounded-xl border border-zinc-800/90 bg-zinc-950/90 p-3.5 text-xs text-zinc-200 shadow-2xl backdrop-blur-md">
      <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-400">
            Hand Alignment
          </p>
          <p className="text-xs font-medium text-zinc-100">{modelName}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            title="Reset alignment"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-orange-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] text-zinc-500 hover:text-zinc-200"
          >
            Done
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        <div>
          <div className="flex justify-between text-[11px] text-zinc-400">
            <label htmlFor="cal-scale">Scale</label>
            <span className="font-mono text-zinc-200">
              {calibration.baseScale.toFixed(2)}x
            </span>
          </div>
          <input
            id="cal-scale"
            type="range"
            min={0.4}
            max={1.4}
            step={0.02}
            value={calibration.baseScale}
            onChange={(e) =>
              onChange({ ...calibration, baseScale: parseFloat(e.target.value) })
            }
            className="firelab-slider w-full"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
            <div key={axis}>
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Pos {axis}</span>
                <span className="font-mono">
                  {Math.round(calibration.offset[idx as 0 | 1 | 2] * 100)}cm
                </span>
              </div>
              <input
                type="range"
                min={-0.12}
                max={0.12}
                step={0.005}
                value={calibration.offset[idx as 0 | 1 | 2]}
                onChange={(e) =>
                  updateOffset(idx as 0 | 1 | 2, parseFloat(e.target.value))
                }
                className="firelab-slider w-full"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(['Roll', 'Yaw', 'Pitch'] as const).map((label, idx) => (
            <div key={label}>
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>{label}</span>
                <span className="font-mono">
                  {Math.round(
                    (calibration.rotationOffset[idx as 0 | 1 | 2] * 180) / Math.PI
                  )}
                  °
                </span>
              </div>
              <input
                type="range"
                min={-Math.PI}
                max={Math.PI}
                step={0.04}
                value={calibration.rotationOffset[idx as 0 | 1 | 2]}
                onChange={(e) =>
                  updateRot(idx as 0 | 1 | 2, parseFloat(e.target.value))
                }
                className="firelab-slider w-full"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
