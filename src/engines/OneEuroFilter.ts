/**
 * Adaptive 1€ (One Euro) low-pass filter for real-time tracking signals.
 * Eliminates high-frequency landmark jitter when stationary while keeping
 * minimal lag during rapid facial expressions (blinks, speech, head turns).
 */
export class OneEuroFilter {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  constructor(minCutoff = 1.4, beta = 0.35, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  public setParams(minCutoff: number, beta: number): void {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * Math.max(0.001, cutoff));
    return 1 / (1 + tau / Math.max(1e-4, dt));
  }

  public filter(x: number, timestampMs: number): number {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = timestampMs;
      this.dxPrev = 0;
      return x;
    }

    const dt = Math.max(0.001, Math.min(0.1, (timestampMs - this.tPrev) / 1000));
    this.tPrev = timestampMs;

    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = this.dxPrev + (dx - this.dxPrev) * aD;
    this.dxPrev = dxHat;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = this.xPrev + (x - this.xPrev) * a;
    this.xPrev = xHat;
    return xHat;
  }

  public reset(): void {
    this.xPrev = null;
    this.tPrev = null;
    this.dxPrev = 0;
  }
}

/**
 * Second-order spring-damper for organic muscle/neck inertia.
 */
export class SpringChannel {
  public value = 0;
  private velocity = 0;

  constructor(initial = 0) {
    this.value = initial;
  }

  public step(target: number, dt: number, stiffness = 120, damping = 18): number {
    const clampedDt = Math.max(0.001, Math.min(0.04, dt));
    const force = (target - this.value) * stiffness;
    const damp = -this.velocity * damping;
    this.velocity += (force + damp) * clampedDt;
    this.value += this.velocity * clampedDt;
    return this.value;
  }

  public reset(val = 0): void {
    this.value = val;
    this.velocity = 0;
  }
}

/**
 * Deterministic 1D value-noise & multi-octave fBm for non-repetitive organic sway.
 */
function hash1D(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function smoothNoise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash1D(i) * 2 - 1;
  const b = hash1D(i + 1) * 2 - 1;
  return a + (b - a) * u;
}

export function fbm1D(x: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += smoothNoise1D(x * freq + o * 19.37) * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.07;
  }
  return sum / norm;
}
