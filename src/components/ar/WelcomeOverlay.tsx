'use client';

import React from 'react';
import { AlertTriangle, Camera, Hand, ShieldCheck } from 'lucide-react';
import { CameraPermissionState } from '@/types/ar';

interface WelcomeOverlayProps {
  permissionState: CameraPermissionState;
  errorMessage: string | null;
  onStartCamera: () => void;
}

export function WelcomeOverlay({
  permissionState,
  errorMessage,
  onStartCamera,
}: WelcomeOverlayProps) {
  const isRequesting = permissionState === 'requesting';
  const hasError =
    permissionState === 'denied' ||
    permissionState === 'unavailable' ||
    permissionState === 'error';

  return (
    <div className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#0b0d10] px-6 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(249,115,22,0.14),transparent_55%)]" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-800/90 bg-zinc-950/90 p-7 shadow-2xl backdrop-blur-xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-orange-500/40 bg-orange-500/10">
              <svg
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5 text-orange-400"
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
            <span className="text-sm font-semibold tracking-[0.2em] text-zinc-100">
              FIRELAB <span className="text-orange-400">AR</span>
            </span>
          </div>
          <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
            LIVE WEBCAM
          </span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
          Real-Time 3D Hand-Tracking AR
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Hold, aim, clutch, rack, pump, and reload life-size 3D models of the
          Glock 17 Gen 5 and Mossberg 590 directly in your hands.
        </p>

        <div className="mt-5 space-y-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5 text-xs text-zinc-300">
          <div className="flex items-center gap-2.5">
            <Hand className="h-4 w-4 shrink-0 text-orange-400" />
            <span>21-point 3D hand tracking with dual-hand reload &amp; clutch</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Camera className="h-4 w-4 shrink-0 text-orange-400" />
            <span>Finger &amp; body depth occlusion with synthesized audio</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              100% local in-browser processing — no video is recorded or uploaded
            </span>
          </div>
        </div>

        {hasError && errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <p className="font-medium text-red-300">Camera Access Required</p>
              <p className="mt-0.5 text-red-200/80">{errorMessage}</p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onStartCamera}
          disabled={isRequesting}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-xs font-semibold tracking-wide text-zinc-950 shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-400 disabled:opacity-60"
        >
          <Camera className="h-4 w-4" />
          <span>
            {isRequesting
              ? 'Requesting Camera Access…'
              : hasError
                ? 'Retry Camera Access'
                : 'Enable Camera & Start AR'}
          </span>
        </button>
      </div>
    </div>
  );
}
