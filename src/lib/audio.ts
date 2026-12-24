import { AudioSettings } from '@/types/firearm';

class FirelabAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private driveCurve: Float32Array<ArrayBuffer> | null = null;
  private settings: AudioSettings = {
    enabled: true,
    masterVolume: 0.8,
    mechanicalVolume: 0.9,
    uiVolume: 0.4,
  };

  public updateSettings(next: AudioSettings) {
    this.settings = { ...next };
  }

  public unlock() {
    this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (!this.settings.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    if (!this.driveCurve) {
      const n = 512;
      const curve = new Float32Array(new ArrayBuffer(n * 4));
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * 3.8);
      }
      this.driveCurve = curve;
    }
    return this.ctx;
  }

  /** For recordings: the running context, or null while the browser keeps the page silent. */
  public running(): AudioContext | null {
    const ctx = this.ensureContext();
    return ctx?.state === 'running' ? ctx : null;
  }

  public mechanicalGain(): number {
    return this.getGain('mechanical');
  }

  private getGain(channel: 'mechanical' | 'ui'): number {
    if (!this.settings.enabled) return 0;
    const ch =
      channel === 'mechanical'
        ? this.settings.mechanicalVolume
        : this.settings.uiVolume;
    return Math.max(0, Math.min(1, this.settings.masterVolume * ch));
  }

  private jitter(spread = 0.04): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || gainVal <= 0.001) return;

    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainVal, t + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.015);
  }

  private playFilteredNoise(
    filterFreq: number,
    q: number,
    duration: number,
    gainVal: number,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
    freqEnd?: number,
    saturate = false
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || gainVal <= 0.001) return;

    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t);
    if (freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + duration);
    }
    filter.Q.setValueAtTime(q, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainVal, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    src.connect(filter);
    if (saturate && this.driveCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.driveCurve;
      filter.connect(shaper);
      shaper.connect(gain);
    } else {
      filter.connect(gain);
    }
    gain.connect(ctx.destination);
    src.start(t, Math.random() * 0.4);
    src.stop(t + duration + 0.02);
  }

  public playUiClick() {
    const g = this.getGain('ui') * 0.12;
    this.playTone(1050, 520, 0.024, 'triangle', g);
  }

  public playUiSelect() {
    const g = this.getGain('ui') * 0.14;
    this.playTone(580, 820, 0.04, 'sine', g);
    this.playTone(920, 1180, 0.045, 'triangle', g * 0.55, 0.03);
  }

  /** Authentic Glock 17 Gen 5 9x19mm gunshot: crack + blast + room tail + slide cycle */
  public playFire() {
    const g = this.getGain('mechanical');
    if (g <= 0.001) return;
    const j = this.jitter(0.045);

    // 1. Sharp supersonic transient crack (0–28ms)
    this.playFilteredNoise(3600 * j, 0.85, 0.032, g * 0.85, 'highpass', 0, 1400, true);
    // 2. Mid-range explosive bark (0–115ms)
    this.playFilteredNoise(1450 * j, 0.7, 0.12, g * 0.75, 'bandpass', 0, 320, true);
    // 3. Chest-thump low-end muzzle blast (0–140ms)
    this.playFilteredNoise(280 * j, 0.9, 0.15, g * 0.7, 'lowpass', 0, 75, true);
    this.playTone(165 * j, 38, 0.11, 'sine', g * 0.55, 0);
    // 4. Indoor room reflection tail (18–440ms)
    this.playFilteredNoise(880 * j, 0.65, 0.42, g * 0.24, 'bandpass', 0.018, 260, false);
    // 5. Steel nDLC slide cycling back & slamming into battery
    this.playFilteredNoise(2400 * j, 3.2, 0.038, g * 0.22, 'bandpass', 0.045);
    this.playFilteredNoise(1650 * j, 2.4, 0.05, g * 0.28, 'bandpass', 0.095);
    this.playTone(230 * j, 95, 0.045, 'triangle', g * 0.2, 0.095);
  }

  /** Realistic 9mm brass casing bouncing on a hard floor */
  public playCasingBounce() {
    const g = this.getGain('mechanical') * 0.13;
    if (g <= 0.001) return;
    const j = this.jitter(0.06);
    const bounces = [
      { delay: 0.21, amp: 1.0 },
      { delay: 0.33, amp: 0.62 },
      { delay: 0.42, amp: 0.36 },
      { delay: 0.49, amp: 0.18 },
    ];
    for (const b of bounces) {
      this.playTone(4350 * j, 4120 * j, 0.032, 'sine', g * b.amp, b.delay);
      this.playTone(7120 * j, 6850 * j, 0.022, 'sine', g * 0.55 * b.amp, b.delay);
      this.playFilteredNoise(5400 * j, 6.0, 0.014, g * 0.4 * b.amp, 'bandpass', b.delay);
    }
  }

  /** Steel slide snapping forward into battery on polymer frame */
  public playSlideRack(compact = false) {
    const g = this.getGain('mechanical');
    const p = (compact ? 1.12 : 1.0) * this.jitter(0.03);
    // Rail glide + recoil spring zip
    this.playFilteredNoise(2700 * p, 3.5, 0.075, g * 0.26, 'bandpass', 0, 1800);
    // Hard steel locking block clack
    this.playFilteredNoise(1850 * p, 2.2, 0.055, g * 0.42, 'bandpass', 0.065, 900, true);
    this.playFilteredNoise(4200 * p, 4.0, 0.025, g * 0.24, 'bandpass', 0.065);
    // Polymer frame thump
    this.playTone(195 * p, 68, 0.06, 'triangle', g * 0.32, 0.065);
  }

  /** Crisp steel slide-stop notch lock */
  public playSlideLock() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    this.playFilteredNoise(3400 * j, 4.8, 0.032, g * 0.32, 'bandpass', 0);
    this.playTone(760 * j, 240, 0.038, 'triangle', g * 0.18, 0);
    this.playTone(170, 75, 0.045, 'sine', g * 0.16, 0.005);
  }

  /** Polymer magwell release + sliding friction */
  public playMagEject() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    // Mag catch button click
    this.playFilteredNoise(2100 * j, 3.8, 0.022, g * 0.22, 'bandpass', 0);
    this.playTone(540 * j, 260, 0.028, 'triangle', g * 0.18, 0);
    // Hollow polymer slide-out whisper
    this.playFilteredNoise(980 * j, 1.8, 0.13, g * 0.24, 'bandpass', 0.025, 620);
  }

  /** Solid Glock polymer mag palm-seat + metallic catch lock */
  public playMagSeat() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    // Hollow polymer slap into grip
    this.playFilteredNoise(680 * j, 1.4, 0.08, g * 0.34, 'lowpass', 0, 240);
    this.playTone(158 * j, 58, 0.075, 'triangle', g * 0.38, 0);
    // Crisp mag-catch lock click 28ms later
    this.playFilteredNoise(2650 * j, 4.2, 0.028, g * 0.28, 'bandpass', 0.028);
    this.playTone(940 * j, 420, 0.026, 'square', g * 0.12, 0.028);
  }

  /** Glock Safe-Action striker dry-fire click (polymer trigger break + crisp metallic snap) */
  public playHammerCock() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    // Trigger safety blade break
    this.playFilteredNoise(2600 * j, 4.5, 0.018, g * 0.25, 'bandpass', 0);
    // Crisp steel striker snap
    this.playFilteredNoise(4400 * j, 5.2, 0.022, g * 0.32, 'bandpass', 0.012);
    this.playTone(1650 * j, 620, 0.02, 'triangle', g * 0.18, 0.012);
    // Subtle polymer housing knock
    this.playTone(250 * j, 110, 0.032, 'sine', g * 0.18, 0.012);
  }

  /** 12-gauge blast: longer, lower and louder than the pistol, with no slide cycling */
  public playShotgunFire() {
    const g = this.getGain('mechanical');
    if (g <= 0.001) return;
    const j = this.jitter(0.04);
    this.playFilteredNoise(2900 * j, 0.7, 0.045, g * 0.95, 'highpass', 0, 900, true);
    this.playFilteredNoise(950 * j, 0.6, 0.2, g * 0.95, 'bandpass', 0, 190, true);
    this.playFilteredNoise(210 * j, 0.9, 0.3, g * 0.95, 'lowpass', 0, 48, true);
    this.playTone(112 * j, 27, 0.24, 'sine', g * 0.8);
    this.playFilteredNoise(620 * j, 0.6, 0.75, g * 0.34, 'bandpass', 0.025, 170);
  }

  /** Forend pulled to the rear: long scrape, then the bolt hits the back */
  public playForendBack() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    this.playFilteredNoise(1500 * j, 1.8, 0.07, g * 0.3, 'bandpass', 0, 950);
    this.playFilteredNoise(1150 * j, 2, 0.06, g * 0.55, 'bandpass', 0.035, 600, true);
    this.playTone(210 * j, 80, 0.07, 'triangle', g * 0.35, 0.035);
  }

  /** Forend pushed home: higher, tighter lock-up */
  public playForendForward() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.03);
    this.playFilteredNoise(2100 * j, 2, 0.05, g * 0.28, 'bandpass', 0, 1400);
    this.playFilteredNoise(1700 * j, 2.2, 0.05, g * 0.6, 'bandpass', 0.025, 800, true);
    this.playFilteredNoise(3700 * j, 4, 0.022, g * 0.26, 'bandpass', 0.028);
    this.playTone(260 * j, 95, 0.06, 'triangle', g * 0.32, 0.025);
  }

  /** A shell pushed past the spring, then the shell stop clicks behind it */
  public playShellLoad() {
    const g = this.getGain('mechanical');
    const j = this.jitter(0.05);
    this.playFilteredNoise(820 * j, 1.6, 0.13, g * 0.26, 'bandpass', 0, 1300);
    this.playFilteredNoise(2500 * j, 4.2, 0.026, g * 0.36, 'bandpass', 0.14);
    this.playTone(620 * j, 260, 0.03, 'triangle', g * 0.22, 0.14);
  }

  /** Plastic hull on the floor: duller than brass */
  public playShellBounce() {
    const g = this.getGain('mechanical') * 0.2;
    const j = this.jitter(0.08);
    [[0.34, 1], [0.48, 0.55], [0.57, 0.3]].forEach(([delay, amp]) => {
      this.playTone(1250 * j, 900 * j, 0.035, 'triangle', g * amp, delay);
      this.playFilteredNoise(2100 * j, 3, 0.022, g * 0.7 * amp, 'bandpass', delay);
    });
  }

  public playCylinderLatch() {
    this.playSlideLock();
  }

  public playCylinderRotate() {
    this.playUiClick();
  }

  public playPumpBack() {
    this.playSlideRack(false);
  }

  public playPumpForward() {
    this.playSlideRack(true);
  }

  public playCartridgeTick(index = 0) {
    const g = this.getGain('mechanical') * 0.16;
    const base = 1150 + (index % 5) * 65;
    this.playTone(base, base * 0.72, 0.024, 'triangle', g);
    this.playFilteredNoise(3100, 5.0, 0.015, g * 0.6, 'bandpass', 0);
  }
}

export const audioEngine = new FirelabAudioEngine();
