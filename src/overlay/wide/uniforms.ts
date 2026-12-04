/** The uniforms the app feeds the Encre v2 shaders each frame. */
export interface Uniforms {
  /** Seconds since the pill opened (`u_time`). */
  time: number;
  level: number;
  low: number;
  mid: number;
  high: number;
  voice: number;
  mode: number;
  /** 1, or 0 under `prefers-reduced-motion`. */
  motion: number;
}

/** Design tokens (the frame's variables). */
export const NEON = [0x6b, 0xff, 0x86] as const;
export const MIST = [0xf1, 0xf5, 0xf2] as const;
export const MID = [0x19, 0x63, 0x35] as const;
export const SPECTRUM_BARS = 30;
export const SPECTRUM_BAR_WIDTH = 3;
export const SPECTRUM_PAD = 10;
