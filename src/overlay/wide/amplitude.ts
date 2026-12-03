// A JavaScript port of the bar heights of encre-v2-spectrum.glsl
// (listenAmp, transAmp), for the Canvas2D fallback used when WebGL is not
// available. Same maths as the shader; keep the two in step.
import type { Uniforms } from "./uniforms";

const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const noise1 = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return mix(hash(i), hash(i + 1), s);
};

export function listenAmp(i: number, t: number, T: number, u: Uniforms) {
  const s = Math.abs(t - 0.5) * 2;
  const spec = mix(
    mix(u.low, u.mid, smoothstep(0, 0.5, s)),
    u.high,
    smoothstep(0.45, 1, s),
  );
  const win = Math.pow(Math.sin(Math.PI * t), 0.75);
  const syll = mix(0.8, 0.5 + 0.5 * noise1(T * 4.3), u.motion);
  const speed = 3 + 10 * u.high;
  const jLive =
    0.5 * noise1(i * 1.73 + T * speed) +
    0.5 * noise1(i * 0.61 - T * speed * 0.7 + 11);
  const j = mix(0.55 + 0.35 * hash(i + 3), jLive, u.motion);
  const raw = spec * win * u.level * (0.45 + 0.55 * syll) * (0.25 + 0.75 * j);
  const speech = 1 - Math.exp(-raw * 3.2);
  const idle = (0.07 + 0.05 * u.motion * Math.sin(T * 2.4 - t * 10)) * win;
  return mix(idle, speech, u.voice);
}

export function transAmp(t: number, T: number, u: Uniforms) {
  const win = Math.pow(Math.sin(Math.PI * t), 0.5);
  const pos = -0.2 + 1.4 * (T * 0.55 - Math.floor(T * 0.55));
  const sweep = Math.exp(-Math.pow((t - pos) / 0.09, 2)) * u.motion;
  return (0.1 + 0.32 * sweep) * win;
}

export const barHeight = (i: number, n: number, T: number, u: Uniforms) => {
  const t = (i + 0.5) / n;
  return Math.min(
    1,
    Math.max(0, mix(listenAmp(i, t, T, u), transAmp(t, T, u), u.mode)),
  );
};
