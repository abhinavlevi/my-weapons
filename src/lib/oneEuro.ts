import * as THREE from 'three';

export interface OneEuroParams {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

const smoothing = (cutoff: number, dt: number) => {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
};

/** One Euro filter (Casiez et al. 2012) over a small vector; speed is the vector's magnitude. */
export class OneEuroVector {
  private x: number[] | null = null;
  private dx: number[] = [];

  private readonly p: OneEuroParams;

  constructor(p: OneEuroParams) {
    this.p = p;
  }

  reset() {
    this.x = null;
  }

  filter(value: number[], dt: number, minCutoff = this.p.minCutoff): number[] {
    if (!this.x) {
      this.x = [...value];
      this.dx = value.map(() => 0);
      return [...value];
    }
    const step = Math.max(dt, 1e-3);
    const ad = smoothing(this.p.dCutoff, step);
    let speedSq = 0;
    for (let i = 0; i < value.length; i++) {
      this.dx[i] += ad * ((value[i] - this.x[i]) / step - this.dx[i]);
      speedSq += this.dx[i] * this.dx[i];
    }
    const a = smoothing(minCutoff + this.p.beta * Math.sqrt(speedSq), step);
    for (let i = 0; i < value.length; i++) this.x[i] += a * (value[i] - this.x[i]);
    return [...this.x];
  }
}

/** One Euro filter on a rotation, using angular velocity so opposing jitter cancels out. */
export class OneEuroQuaternion {
  private q: THREE.Quaternion | null = null;
  private readonly omega = new THREE.Vector3();

  private readonly p: OneEuroParams;

  constructor(p: OneEuroParams) {
    this.p = p;
  }

  reset() {
    this.q = null;
    this.omega.set(0, 0, 0);
  }

  filter(value: THREE.Quaternion, dt: number, minCutoff = this.p.minCutoff): THREE.Quaternion {
    if (!this.q) {
      this.q = value.clone();
      return value.clone();
    }
    const step = Math.max(dt, 1e-3);
    const d = value.clone().multiply(this.q.clone().invert());
    if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const s = Math.hypot(d.x, d.y, d.z);
    const angle = 2 * Math.atan2(s, d.w);
    const rate = s > 1e-9 ? angle / s / step : 0;
    this.omega.lerp(new THREE.Vector3(d.x * rate, d.y * rate, d.z * rate), smoothing(this.p.dCutoff, step));
    this.q.slerp(value, smoothing(minCutoff + this.p.beta * this.omega.length(), step));
    return this.q.clone();
  }
}
