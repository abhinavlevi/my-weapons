'use client';

import React, { useEffect, useState } from 'react';
import { AR_CONFIG } from '@/config/arConfig';
import { PistolHud, PistolReadout, TrackingDiagnostics } from '@/types/ar';

interface DiagnosticsPanelProps {
  diagnostics: TrackingDiagnostics;
  hud: PistolHud;
  renderFpsRef: React.MutableRefObject<number>;
  readoutRef: React.MutableRefObject<PistolReadout>;
  onClose: () => void;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;

const MODE_LABEL: Record<PistolHud['mode'], string> = {
  holstered: 'holstered',
  ready: 'ready',
  firing: 'firing',
  emptyLocked: 'empty, slide locked',
  magOut: 'magazine out',
  magInserted: 'magazine inserted',
  racking: 'slide racking',
};

export function DiagnosticsPanel({
  diagnostics: d,
  hud,
  renderFpsRef,
  readoutRef,
  onClose,
}: DiagnosticsPanelProps) {
  const [live, setLive] = useState<{ fps: number; g: PistolReadout } | null>(null);
  useEffect(() => {
    const id = setInterval(
      () => setLive({ fps: renderFpsRef.current, g: { ...readoutRef.current } }),
      120
    );
    return () => clearInterval(id);
  }, [renderFpsRef, readoutRef]);
  const g = live?.g;
  const score = (v: number | undefined, note?: string | false) =>
    `${percent(v ?? 0)}${note ? ` · ${note}` : ''}`;

  const rows: [string, string][] = [
    ['Render', `${live?.fps ?? 0} fps`],
    ['Tracking', `${d.fps} fps`],
    ['Detect avg / max', `${d.cvMs} / ${d.cvMaxMs} ms`],
    ['Camera', d.resolution],
    ['Tracking state', d.phase],
    ['Hands', String(d.handsCount)],
    ['Gun hand', `${d.handedness} (${percent(d.handednessConfidence)})`],
    ['Detection score', percent(d.confidence)],
    ['Distance', `${d.distanceCm} cm`],
  ];

  const pistol: [string, string][] = [
    ['State', MODE_LABEL[hud.mode]],
    ['Magazine', hud.rounds === null ? 'out' : `${hud.rounds} / ${AR_CONFIG.pistol.magazineCapacity}`],
    ['Chamber', hud.chambered ? 'loaded' : 'empty'],
    ['Slide', hud.slideLocked ? 'locked back' : hud.mode === 'racking' ? 'held' : 'forward'],
    ['Last blocked', g?.lastBlocked || '-'],
  ];

  const gestures: [string, string][] = [
    ['Grip closed', score(g?.grip)],
    ['Trigger curl', score(g?.trigger, g?.triggerArmed && 'armed')],
    ['Thumb release', score(g?.magRelease, g?.magReleasePrimed && 'press now')],
    ['Magazine pick-up', score(g?.pickUp, g?.holdingMagazine && 'holding')],
    ['Magazine aligned', score(g?.align)],
    ['Slide pinch', score(g?.slidePinch)],
    ['Two-hand hold', score(g?.support, g?.supporting && 'on')],
  ];

  return (
    <div className="w-64 rounded-xl border border-zinc-800/90 bg-zinc-950/85 p-3 font-mono text-[11px] text-zinc-300 shadow-2xl backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          Debug
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[10px] text-zinc-500 hover:text-zinc-200"
        >
          Hide (D)
        </button>
      </div>
      {[pistol, gestures, rows].map((group, i) => (
        <dl key={i} className={i ? 'mt-2 space-y-1 border-t border-zinc-800 pt-2' : 'space-y-1'}>
          {group.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="shrink-0 text-zinc-500">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      ))}
      <p className="mt-2 border-t border-zinc-800 pt-2 text-[10px] leading-relaxed text-zinc-500">
        Axes: red barrel, green up, blue shooter&apos;s right
      </p>
    </div>
  );
}
