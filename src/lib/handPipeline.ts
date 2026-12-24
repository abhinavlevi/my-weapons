import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { type HandDetection, HandTracker, videoIntrinsics } from './handTracking';
import { assignHands, palmOf, removeDuplicates, type SlotMemory } from './handSlots';

type Label = 'Left' | 'Right';

export interface PipelineResult {
  /** null when that hand was not in this frame */
  gun: HandTransform | null;
  support: HandTransform | null;
  handsCount: number;
}

/**
 * Raw detections in, gun hand and support hand out.
 * Pure apart from its own memory, so recordings replay through exactly the live code.
 */
export class HandPipeline {
  preferred: Label = 'Right';
  locked = true;
  private readonly trackers = { gun: new HandTracker(), support: new HandTracker() };
  private readonly memory: { gun: SlotMemory | null; support: SlotMemory | null } = {
    gun: null,
    support: null,
  };

  /** Drop filter history for a hand that has fully gone. */
  forget(slot: 'gun' | 'support') {
    this.trackers[slot].reset();
  }

  reset() {
    this.forget('gun');
    this.forget('support');
    this.memory.gun = this.memory.support = null;
  }

  /** @param time when the picture was captured (ms) */
  process(detections: HandDetection[], time: number, videoAspect: number): PipelineResult {
    const intrinsics = videoIntrinsics(videoAspect);
    const hands = removeDuplicates(
      detections.filter((h) => h.score >= AR_CONFIG.tracking.minConfidence),
      videoAspect
    );
    const slots = assignHands(hands, this.memory, {
      now: time,
      videoAspect,
      preferred: this.preferred,
      locked: this.locked,
    });
    const track = (slot: 'gun' | 'support') => {
      const index = slots[slot];
      if (index === -1) return null;
      const pose = this.trackers[slot].update(hands[index], time, intrinsics, hands.length);
      const palm = palmOf(hands[index], videoAspect);
      this.memory[slot] = { x: palm.x, y: palm.y, label: pose.handedness, seenAt: time };
      return pose;
    };
    return { gun: track('gun'), support: track('support'), handsCount: hands.length };
  }
}
