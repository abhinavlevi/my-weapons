import { SHOTGUN_CONFIG } from './config';

const NAMES = [
  'shot-crack-1', 'shot-crack-2', 'shot-crack-3', 'shot-boom', 'shot-clunk', 'shot-tail',
  'pump-back-1', 'pump-back-2', 'pump-back-3',
  'pump-forward-1', 'pump-forward-2', 'pump-forward-3', 'pump-slide',
  'shell-load-1', 'shell-load-2', 'shell-load-3',
  'shell-floor-1', 'shell-floor-2',
  'dry-click',
] as const;
type SoundName = (typeof NAMES)[number];
export type SoundBuffers = Record<SoundName, AudioBuffer>;

/** Fetch and decode everything up front. Works before the page is allowed to make sound. */
export async function loadShotgunSounds(base = '/sounds/shotgun'): Promise<SoundBuffers> {
  const decoder = new OfflineAudioContext(1, 1, 48000);
  const entries = await Promise.all(
    NAMES.map(async (name) => {
      const response = await fetch(`${base}/${name}.wav`);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return [name, await decoder.decodeAudioData(await response.arrayBuffer())] as const;
    })
  );
  return Object.fromEntries(entries) as SoundBuffers;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How a pump stroke of this speed (full strokes per second) sounds. */
export function pumpVoice(speed: number): { rate: number; gain: number } {
  const k = clamp(Math.abs(speed) / SHOTGUN_CONFIG.sound.normalSpeed, 0.1, 2.5);
  return { rate: clamp(k ** 0.22, 0.8, 1.25), gain: clamp(0.3 + 0.6 * k, 0.35, 1.15) };
}

/** Seconds until something thrown upward at `up` m/s has fallen `drop` metres. */
export const fallTime = (up: number, drop: number) => (up + Math.sqrt(up * up + 2 * 9.8 * drop)) / 9.8;

/**
 * Plays the recordings through one bus: gain, limiter, then a soft ceiling for the first
 * milliseconds that the limiter is too slow to catch. Give it an OfflineAudioContext to test it.
 */
export class ShotgunSounds {
  private readonly bus: GainNode;
  private readonly slideGain: GainNode;
  private readonly slideSource: AudioBufferSourceNode;
  private slideOn = false;
  private last: Record<string, number> = {};
  private readonly ctx: BaseAudioContext;
  private readonly buffers: SoundBuffers;
  private readonly random: () => number;

  constructor(ctx: BaseAudioContext, buffers: SoundBuffers, random: () => number = Math.random) {
    this.ctx = ctx;
    this.buffers = buffers;
    this.random = random;
    this.bus = ctx.createGain();
    this.bus.gain.value = 1.3;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.14;
    const ceiling = ctx.createWaveShaper();
    // Straight up to 0.7, then bends to stay under 0.97
    const curve = new Float32Array(new ArrayBuffer(2049 * 4));
    for (let i = 0; i < curve.length; i++) {
      const v = ((i / (curve.length - 1)) * 2 - 1) * 2;
      const a = Math.abs(v);
      curve[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
    }
    ceiling.curve = curve;
    // The curve covers -2..2
    const half = ctx.createGain();
    half.gain.value = 0.5;
    this.bus.connect(limiter).connect(half).connect(ceiling).connect(ctx.destination);

    this.slideGain = ctx.createGain();
    this.slideGain.gain.value = 0;
    this.slideSource = ctx.createBufferSource();
    this.slideSource.buffer = buffers['pump-slide'];
    this.slideSource.loop = true;
    this.slideSource.connect(this.slideGain).connect(this.bus);
    this.slideSource.start();
  }

  /** One of `count` recordings, never the same twice running. */
  private pick(stem: string, count: number): SoundName {
    let i = 1 + Math.floor(this.random() * count);
    if (i === this.last[stem]) i = (i % count) + 1;
    this.last[stem] = i;
    return `${stem}-${i}` as SoundName;
  }

  private vary = (spread: number) => 1 + (this.random() * 2 - 1) * spread;

  private play(name: SoundName, gain: number, rate = 1, delay = 0) {
    if (gain <= 0.001) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    const level = this.ctx.createGain();
    level.gain.value = gain;
    source.connect(level).connect(this.bus);
    source.start(delay ? this.ctx.currentTime + delay : 0);
  }

  /** Crack, boom, the action's clunk, and the room answering. Each layer varies on its own. */
  fire(volume: number) {
    const pitch = this.vary(0.05);
    this.play(this.pick('shot-crack', 3), volume * 1.15 * this.vary(0.08), pitch * this.vary(0.03));
    this.play('shot-boom', volume * 1.25 * this.vary(0.08), pitch * this.vary(0.05));
    this.play('shot-clunk', volume * 0.34 * this.vary(0.2), this.vary(0.08), 0.055);
    this.play('shot-tail', volume * 0.62 * this.vary(0.12), this.vary(0.06), 0.012);
  }

  /** The forend reaching the back or the front. */
  pump(direction: 'back' | 'forward', speed: number, volume: number) {
    const { rate, gain } = pumpVoice(speed);
    this.play(this.pick(`pump-${direction}`, 3), volume * 0.62 * gain * this.vary(0.08), rate * this.vary(0.03));
  }

  /** Every frame: the scrape of the forend, as fast and as loud as it moves right now. */
  slide(speed: number, volume: number) {
    const moving = Math.abs(speed) > SHOTGUN_CONFIG.sound.quietBelow;
    if (!moving && !this.slideOn) return;
    this.slideOn = moving;
    const { rate, gain } = pumpVoice(speed);
    const now = this.ctx.currentTime;
    this.slideGain.gain.setTargetAtTime(moving ? volume * 0.3 * gain : 0, now, 0.012);
    if (moving) this.slideSource.playbackRate.setTargetAtTime(rate, now, 0.015);
  }

  loadShell(volume: number) {
    this.play(this.pick('shell-load', 3), volume * 0.6 * this.vary(0.1), this.vary(0.05));
  }

  shellOnFloor(delay: number, volume: number) {
    this.play(this.pick('shell-floor', 2), volume * 0.32 * this.vary(0.15), this.vary(0.07), delay);
  }

  dryClick(volume: number) {
    this.play('dry-click', volume * 0.55 * this.vary(0.08), this.vary(0.03));
  }

  close() {
    this.slideSource.stop();
    this.bus.disconnect();
  }
}
