// The mic-blocked wake-up of encre-v2-wakeup.glsl, as a pure function of time.
// The shader samples a texture of the orb, which the page cannot hand it, so
// the page applies the same maths to the orb's CSS transform instead.
const SEG = 0.08; // 6 segments of 80 ms (--duration-micro)
const BURST = 0.48;
const RING_S = 0.6;
export const WAKE_AMP_PX = 6;
export const WAKE_PERIOD_S = 2.4;
/** The motion spec: stop after about three bursts. */
export const WAKE_BURSTS = 3;

export interface Wake {
  dx: number;
  /** Radians, positive turns clockwise on screen. */
  angle: number;
  /** 0..1 progress of the ring leaving the orb, null when there is none. */
  ring: number | null;
}

export function wake(seconds: number, motion: number): Wake {
  const still = { dx: 0, angle: 0, ring: null };
  if (motion === 0 || seconds >= WAKE_BURSTS * WAKE_PERIOD_S) return still;
  const ph = seconds % WAKE_PERIOD_S;
  const ring = ph <= RING_S ? ph / RING_S : null;
  if (ph > BURST) return { ...still, ring };
  const k = ph / BURST;
  const decay = (1 - k) * (1 - k);
  const osc = Math.sin((ph / SEG) * Math.PI);
  return { dx: WAKE_AMP_PX * osc * decay, angle: 0.2 * osc * decay, ring };
}
