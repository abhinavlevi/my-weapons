'use client';

import React, { useEffect, useRef, useState } from 'react';
import { landmarkRecorder, type Recording, saveRecording } from '@/lib/recorder';
import type { TrackingDiagnostics } from '@/types/ar';
import { weaponGestureRows, type WeaponHud, type WeaponReadouts, weaponStateRows } from '@/weapons';
import type { TriggerReadout } from '@/weapons/shared/trigger';

interface DiagnosticsPanelProps {
  diagnostics: TrackingDiagnostics;
  hud: WeaponHud;
  renderFpsRef: React.MutableRefObject<number>;
  readoutRefs: WeaponReadouts;
  syncPicture: boolean;
  onSyncPicture: (on: boolean) => void;
  recordInfo: () => Pick<Recording, 'videoAspect' | 'preferred' | 'weapon'>;
  onClose: () => void;
}

/** Longer for the shotgun: taking the pump several times needs it */
const RECORD_SECONDS = { pistol: 10, shotgun: 20 };
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function DiagnosticsPanel({
  diagnostics: d,
  hud,
  renderFpsRef,
  readoutRefs,
  syncPicture,
  onSyncPicture,
  recordInfo,
  onClose,
}: DiagnosticsPanelProps) {
  const [live, setLive] = useState<{
    fps: number;
    g: TriggerReadout;
    state: [string, string][];
    own: [string, string][];
  } | null>(null);
  useEffect(() => {
    const id = setInterval(
      () =>
        setLive({
          fps: renderFpsRef.current,
          g: { ...readoutRefs[hud.weapon].current },
          state: weaponStateRows(hud, readoutRefs),
          own: weaponGestureRows(hud.weapon, readoutRefs),
        }),
      120
    );
    return () => clearInterval(id);
  }, [renderFpsRef, readoutRefs, hud]);
  const g = live?.g;
  const score = (v: number | undefined, note?: string | false) =>
    `${percent(v ?? 0)}${note ? ` · ${note}` : ''}`;

  const speed: [string, string][] = [
    ['Camera to screen', `${d.captureKnown ? '' : '≥ '}${d.latencyMs} ms`],
    ['  camera delivery', d.captureKnown ? `${d.deliveryMs} ms` : 'hidden by browser, not counted'],
    ['  detect avg / max', `${d.cvMs} / ${d.cvMaxMs} ms`],
    ['  gun predicted by', syncPicture ? 'off (synced)' : `${d.predictedMs} ms`],
    ['Render', `${live?.fps ?? 0} fps`],
    ['Tracking', `${d.fps} fps${d.skippedPerSec ? ` (${d.skippedPerSec}/s skipped)` : ''}`],
    ['Camera', `${d.resolution}, got ${d.cameraFps}`],
    ['Detector', d.detector],
    ['Shoulder tracking', d.shoulders],
  ];

  const rows: [string, string][] = [
    ['Tracking state', d.foreshortened ? `${d.phase}, end-on` : d.phase],
    ['Hands', String(d.handsCount)],
    ['Gun hand', `${d.handedness} (${percent(d.handednessConfidence)})`],
    ['Detection score', percent(d.confidence)],
    ['Distance', `${d.distanceCm} cm`],
  ];

  const gestures: [string, string][] = [
    ['Grip closed', score(g?.grip)],
    ['Trigger travel', score(g?.trigger, g?.triggerBlocked || (g?.triggerArmed && 'armed'))],
    ['Index finger seen', score(g?.indexVisible, `±${(g?.indexNoise ?? 0).toFixed(1)}°`)],
    ['Index joints', (g?.indexJoints ?? [0, 0, 0]).map((a) => `${Math.round(a)}°`).join(' ')],
    ...(live?.own ?? []),
  ];

  const [record, setRecord] = useState<{ phase: 'ready' | 'recording'; left: number } | null>(null);
  const latest = useRef({ d, fps: 0, recordInfo });
  useEffect(() => {
    latest.current = { d, fps: live?.fps ?? 0, recordInfo };
  });
  useEffect(() => {
    if (!record) return;
    const id = setTimeout(() => {
      if (record.left > 1) return setRecord({ ...record, left: record.left - 1 });
      if (record.phase === 'ready') {
        landmarkRecorder.start(latest.current.recordInfo());
        return setRecord({ phase: 'recording', left: RECORD_SECONDS[latest.current.recordInfo().weapon ?? 'pistol'] });
      }
      const { d: now, fps } = latest.current;
      const done = landmarkRecorder.finish({
        cameraToScreenMs: now.latencyMs,
        captureTimeKnown: String(now.captureKnown),
        cameraDeliveryMs: now.deliveryMs,
        predictedMs: now.predictedMs,
        detectMs: now.cvMs,
        detectMaxMs: now.cvMaxMs,
        renderFps: fps,
        trackingFps: now.fps,
        cameraFps: now.cameraFps,
        skippedPerSec: now.skippedPerSec,
        camera: now.resolution,
        detector: now.detector,
      });
      if (done) saveRecording(done);
      setRecord(null);
    }, 1000);
    return () => clearTimeout(id);
  }, [record]);

  return (
    <div className="max-h-[calc(100dvh-4.5rem)] w-72 overflow-y-auto rounded-xl border border-zinc-800/90 bg-zinc-950/85 p-3 font-mono text-[11px] text-zinc-300 shadow-2xl backdrop-blur-md">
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
      {[speed, live?.state ?? [], gestures, rows].map((group, i) => (
        <dl key={i} className={i ? 'mt-2 space-y-1 border-t border-zinc-800 pt-2' : 'space-y-1'}>
          {group.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="shrink-0 whitespace-pre text-zinc-500">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      ))}
      <button
        type="button"
        disabled={record !== null}
        onClick={() => setRecord({ phase: 'ready', left: 3 })}
        className={`mt-2 w-full rounded-lg px-2 py-1.5 text-center ${
          record?.phase === 'recording'
            ? 'bg-red-500/30 text-red-200'
            : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
        }`}
      >
        {record === null
          ? `Record landmarks (${RECORD_SECONDS[recordInfo().weapon ?? 'pistol']} s)`
          : record.phase === 'ready'
            ? `Get in position… ${record.left}`
            : `Recording… ${record.left}`}
      </button>
      <button
        type="button"
        onClick={() => onSyncPicture(!syncPicture)}
        className="mt-1.5 w-full rounded-lg bg-zinc-800 px-2 py-1.5 text-center hover:bg-zinc-700"
      >
        Picture: {syncPicture ? 'synced (delayed, exact)' : 'live (gun predicted)'}
      </button>
      <p className="mt-2 border-t border-zinc-800 pt-2 text-[10px] leading-relaxed text-zinc-500">
        Axes: red barrel, green up, blue shooter&apos;s right. Shotgun: cage = grab zone (yellow: can grab, green: attached), pink ball = shoulder pocket (green: seated), white ball = end of the stock
      </p>
    </div>
  );
}
