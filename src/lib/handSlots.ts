import type { HandDetection } from './handTracking';
import { AR_CONFIG } from '@/config/arConfig';

type Label = 'Left' | 'Right';

export interface SlotMemory {
  /** Palm centre in video pixels / video height */
  x: number;
  y: number;
  label: Label;
  seenAt: number;
}

interface Palm {
  x: number;
  y: number;
  size: number;
}

export function palmOf(det: HandDetection, videoAspect: number): Palm {
  const at = (i: number) => ({ x: det.landmarks[i].x * videoAspect, y: det.landmarks[i].y });
  const joints = [0, 5, 9, 13, 17].map(at);
  const span = (a: number, b: number) =>
    Math.hypot(joints[a].x - joints[b].x, joints[a].y - joints[b].y);
  return {
    x: joints.reduce((s, p) => s + p.x, 0) / 5,
    y: joints.reduce((s, p) => s + p.y, 0) / 5,
    size: Math.max(span(0, 2), span(1, 4) * 1.4, 0.02),
  };
}

/** MediaPipe sometimes reports one hand twice; keep the more confident copy. */
export function removeDuplicates(dets: HandDetection[], videoAspect: number): HandDetection[] {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const kept: { det: HandDetection; palm: Palm }[] = [];
  for (const det of sorted) {
    const palm = palmOf(det, videoAspect);
    const copy = kept.some(
      (k) =>
        Math.hypot(k.palm.x - palm.x, k.palm.y - palm.y) <
        AR_CONFIG.tracking.duplicateDistance * Math.max(k.palm.size, palm.size)
    );
    if (!copy) kept.push({ det, palm });
  }
  return kept.map((k) => k.det);
}

/**
 * Decide which detection is the gun hand and which is the support hand.
 * Position continuity wins, so one wrong left/right label cannot move the gun.
 */
export function assignHands(
  dets: HandDetection[],
  memory: { gun: SlotMemory | null; support: SlotMemory | null },
  opts: { now: number; videoAspect: number; preferred: Label; locked: boolean }
): { gun: number; support: number } {
  const cfg = AR_CONFIG.tracking;
  const palms = dets.map((d) => palmOf(d, opts.videoAspect));
  const fresh = (m: SlotMemory | null) =>
    m && opts.now - m.seenAt < cfg.holdMs + cfg.fadeOutMs ? m : null;
  const gunMem = fresh(memory.gun);
  const supMem = fresh(memory.support);

  const cost = (i: number, m: SlotMemory) => {
    const dist = Math.hypot(palms[i].x - m.x, palms[i].y - m.y) / palms[i].size;
    if (dist > cfg.maxJump) return Infinity;
    return dist + (dets[i].label === m.label ? 0 : cfg.labelMismatchCost);
  };

  // Best combined match; leaving a remembered hand unmatched costs more than any valid match
  const MISS = cfg.maxJump + cfg.labelMismatchCost + 1;
  let best = { gun: -1, support: -1, cost: Infinity };
  for (let g = -1; g < dets.length; g++) {
    for (let s = -1; s < dets.length; s++) {
      if (g !== -1 && g === s) continue;
      if ((g !== -1 && !gunMem) || (s !== -1 && !supMem)) continue;
      const c =
        (gunMem ? (g === -1 ? MISS : cost(g, gunMem)) : 0) +
        (supMem ? (s === -1 ? MISS : cost(s, supMem)) : 0);
      if (c < best.cost) best = { gun: g, support: s, cost: c };
    }
  }
  let { gun, support } = best;

  const free = dets.map((_, i) => i).filter((i) => i !== gun && i !== support);
  if (gun === -1 && !gunMem && free.length) {
    const wanted = free.find((i) => dets[i].label === opts.preferred);
    const gunLostFor = memory.gun ? opts.now - memory.gun.seenAt : Infinity;
    if (wanted !== undefined) gun = wanted;
    else if (!opts.locked || gunLostFor > cfg.rebindMs) gun = free[0];
  }
  // Only the other hand is left on screen: hand the gun over instead of staying invisible
  if (gun === -1 && !gunMem && support !== -1 && dets.length === 1) {
    if (memory.gun && opts.now - memory.gun.seenAt > cfg.rebindMs) {
      gun = support;
      support = -1;
    }
  }
  if (support === -1) {
    const next = free.find((i) => i !== gun);
    if (next !== undefined) support = next;
  }
  return { gun, support };
}
