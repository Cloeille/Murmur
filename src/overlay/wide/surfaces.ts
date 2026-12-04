// The orb and the spectrum of the Encre v2 pill: WebGL with the design
// shaders, or, when WebGL cannot start, Canvas2D bars and a CSS orb.
import orbShader from "./shaders/orb.glsl?raw";
import spectrumShader from "./shaders/spectrum.glsl?raw";
import { barHeight } from "./amplitude";
import { ShaderSurface } from "./glSurface";
import {
  MID,
  MIST,
  NEON,
  SPECTRUM_BAR_WIDTH,
  SPECTRUM_BARS,
  SPECTRUM_PAD,
  type Uniforms,
} from "./uniforms";

export const ORB_PX = 52;
export const SPECTRUM_W = 220;
export const SPECTRUM_H = 52;

const rgb = (color: readonly number[]) => color.map((value) => value / 255);

export interface WideSurfaces {
  /** True when the orb had to fall back to its CSS disc. */
  orbFallback: boolean;
  draw: (uniforms: Uniforms) => void;
  dispose: () => void;
}

/** Sizes `canvas` for the screen's density; returns the device size. */
const sizeCanvas = (canvas: HTMLCanvasElement, w: number, h: number) => {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  return { dpr, width: canvas.width, height: canvas.height };
};

export function createSurfaces(
  orbCanvas: HTMLCanvasElement,
  spectrumCanvas: HTMLCanvasElement,
): WideSurfaces {
  const orbSize = sizeCanvas(orbCanvas, ORB_PX, ORB_PX);
  const spectrumSize = sizeCanvas(spectrumCanvas, SPECTRUM_W, SPECTRUM_H);
  const orb = ShaderSurface.create(orbCanvas, orbShader);
  const spectrum = ShaderSurface.create(spectrumCanvas, spectrumShader);
  const context2d = spectrum ? null : spectrumCanvas.getContext("2d");

  return {
    orbFallback: orb === null,
    draw: (u) => {
      orb?.draw(orbSize.width, orbSize.height, {
        u_resolution: [orbSize.width, orbSize.height],
        u_time: u.time,
        u_level: u.level,
        u_voice: u.voice,
        u_mode: u.mode,
        u_motion: u.motion,
        u_neon: rgb(NEON),
        u_core: rgb(MIST),
        u_deep: rgb(MID),
      });
      spectrum?.draw(spectrumSize.width, spectrumSize.height, {
        u_resolution: [SPECTRUM_W, SPECTRUM_H],
        u_time: u.time,
        u_level: u.level,
        u_low: u.low,
        u_mid: u.mid,
        u_high: u.high,
        u_voice: u.voice,
        u_mode: u.mode,
        u_motion: u.motion,
        u_bars: SPECTRUM_BARS,
        u_barWidth: SPECTRUM_BAR_WIDTH,
        u_neon: rgb(NEON),
        u_core: rgb(MIST),
        u_pad: SPECTRUM_PAD,
        u_dpr: spectrumSize.dpr,
      });
      if (context2d) drawBars(context2d, spectrumSize.dpr, u);
    },
    dispose: () => {
      orb?.dispose();
      spectrum?.dispose();
    },
  };
}

/** Fallback: plain neon bars with the same heights as the shader. */
function drawBars(context: CanvasRenderingContext2D, dpr: number, u: Uniforms) {
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, SPECTRUM_W, SPECTRUM_H);
  const inner = SPECTRUM_W - 2 * SPECTRUM_PAD;
  const pitch = inner / SPECTRUM_BARS;
  const reach = SPECTRUM_H / 2 - SPECTRUM_PAD * 0.6 - SPECTRUM_BAR_WIDTH / 2;
  context.lineCap = "round";
  context.lineWidth = SPECTRUM_BAR_WIDTH;
  for (let i = 0; i < SPECTRUM_BARS; i++) {
    const a = barHeight(i, SPECTRUM_BARS, u.time, u);
    const x = SPECTRUM_PAD + (i + 0.5) * pitch;
    const half = a * reach;
    context.globalAlpha = 0.38 + 0.62 * Math.min(1, a / 0.45);
    context.strokeStyle = `rgb(${NEON.join(",")})`;
    context.beginPath();
    context.moveTo(x, SPECTRUM_H / 2 - half);
    context.lineTo(x, SPECTRUM_H / 2 + half);
    context.stroke();
  }
  context.globalAlpha = 1;
}
