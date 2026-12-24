'use client';

import React from 'react';
import { Hand, Keyboard, X } from 'lucide-react';
import { WeaponId } from '@/weapons';

interface HelpPopoverProps {
  weapon: WeaponId;
  helpText: string;
  onClose: () => void;
}

export function HelpPopover({ weapon, helpText, onClose }: HelpPopoverProps) {
  const gestures =
    weapon === 'pistol'
      ? [
          { action: 'Fire', detail: 'Squeeze your gun-hand index finger' },
          { action: '2-Hand Clutch', detail: 'Wrap your support hand around the grip to cut recoil' },
          { action: 'Rack Slide', detail: 'Pinch the top slide with your 2nd hand and pull back' },
          { action: 'Reload Mag', detail: 'Pinch bottom of grip & pull down; reach low for fresh mag & seat' },
        ]
      : [
          { action: 'Fire', detail: 'Squeeze your trigger-hand index finger' },
          { action: 'Pump Action', detail: 'Grab the ribbed fore-end with your 2nd hand and slide back & forward' },
          { action: 'Reload Shells', detail: 'Bring your support hand near the loading port to feed shells' },
          { action: 'Aim & Shoulder', detail: 'Hold both hands steady in frame for full 2-hand alignment' },
        ];

  return (
    <div className="w-80 rounded-2xl border border-zinc-800/90 bg-zinc-950/92 p-4 text-xs text-zinc-200 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex items-center justify-between border-b border-zinc-800/80 pb-2">
        <div className="flex items-center gap-2">
          <Hand className="h-3.5 w-3.5 text-orange-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-100">
            Controls · {weapon === 'pistol' ? 'Glock 17' : 'Mossberg 590'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close guide"
          className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2">
        {gestures.map((g) => (
          <div
            key={g.action}
            className="rounded-xl border border-zinc-800/70 bg-zinc-900/50 px-3 py-2"
          >
            <p className="text-[11px] font-semibold text-orange-300">
              {g.action}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
              {g.detail}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3 rounded-xl border border-zinc-800/70 bg-zinc-900/40 px-3 py-2">
        <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          <Keyboard className="h-3 w-3 text-orange-400" />
          Keyboard Shortcuts
        </p>
        <p className="font-mono text-[10px] leading-relaxed text-zinc-400">
          1 / 2: Switch · Space: Trigger · S: Safety · L: Hand Lock · H: Help · D: Debug · {helpText}
        </p>
      </div>
    </div>
  );
}
