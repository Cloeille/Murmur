// App-side smoothing of the Murmur Wide data (encre-v2-motion-spec.md). The
// shaders are stateless: everything that has memory lives here.
import { voiceLevel } from "../waveform";

/** Seconds, from the motion spec. */
export const ATTACK_S = 0.08;
export const RELEASE_S = 0.25;
export const TWEEN_S = 0.25;

/** The voice is heard above ON and lost below OFF (a hysteresis, so a
 * breath on the microphone does not flicker the pill). There is no VAD in
 * the backend: this stands in for the spec's `u_voice` 0/1. */
export const VOICE_ON = 0.12;
export const VOICE_OFF = 0.06;

export interface Bands {
  level: number;
  low: number;
  mid: number;
  high: number;
}

const mean = (values: readonly number[]) =>
  values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The 16 `mic-level` buckets (400-4000 Hz, narrow ones first) cut into
 * thirds for the spectrum's low, mid and high bands. The backend sends no
 * RMS nor the 80-300 Hz / 2-8 kHz ranges of the design; see the PR's API
 * gaps. */
export function bandsFrom(levels: readonly number[]): Bands {
  return {
    level: voiceLevel(levels),
    low: clamp01(mean(levels.slice(0, 5))),
    mid: clamp01(mean(levels.slice(5, 11))),
    high: clamp01(mean(levels.slice(11, 16))),
  };
}

/** One-pole envelope: quick to rise, slower to fall. */
export function envelope(
  current: number,
  target: number,
  dtSeconds: number,
): number {
  const tau = target > current ? ATTACK_S : RELEASE_S;
  return target + (current - target) * Math.exp(-dtSeconds / tau);
}

const easeInOut = (x: number) => x * x * (3 - 2 * x);

/** A 0..1 value that tweens to its 0/1 target in `TWEEN_S`, ease-in-out
 * and symmetric both ways. */
export class Tween {
  private from: number;
  private to: number;
  private elapsed = TWEEN_S;

  constructor(value: number) {
    this.from = value;
    this.to = value;
  }

  get value() {
    return this.from + (this.to - this.from) * easeInOut(this.progress);
  }

  private get progress() {
    return Math.min(1, this.elapsed / TWEEN_S);
  }

  set(target: number) {
    if (target === this.to) return;
    this.from = this.value;
    this.to = target;
    this.elapsed = 0;
  }

  step(dtSeconds: number) {
    this.elapsed += dtSeconds;
    return this.value;
  }
}

/** The uniforms of one frame, kept between frames. */
export class WideSignals {
  level = 0;
  low = 0;
  mid = 0;
  high = 0;
  private voiced = false;
  private readonly voice = new Tween(0);
  private readonly mode = new Tween(0);

  step(
    target: Bands,
    transcribing: boolean,
    dtSeconds: number,
  ): {
    level: number;
    low: number;
    mid: number;
    high: number;
    voice: number;
    mode: number;
  } {
    this.level = envelope(this.level, target.level, dtSeconds);
    this.low = envelope(this.low, target.low, dtSeconds);
    this.mid = envelope(this.mid, target.mid, dtSeconds);
    this.high = envelope(this.high, target.high, dtSeconds);
    this.voiced = this.voiced
      ? target.level > VOICE_OFF
      : target.level > VOICE_ON;
    this.voice.set(this.voiced && !transcribing ? 1 : 0);
    this.mode.set(transcribing ? 1 : 0);
    return {
      level: this.level,
      low: this.low,
      mid: this.mid,
      high: this.high,
      voice: this.voice.step(dtSeconds),
      mode: this.mode.step(dtSeconds),
    };
  }
}
