// Port of docs/design/murmur-listening/encre-v2-spectrum.glsl. Changes: u_dpr,
// and the two lines marked with a comment. The maths is otherwise untouched.
precision highp float;

/** @resolution */
uniform vec2 u_resolution;

/** @time */
uniform float u_time;

/**
 * @label Level (smoothed RMS)
 * @default 0.7
 * @range 0, 1
 */
uniform float u_level;

/**
 * @label Low band (80–300 Hz)
 * @default 0.8
 * @range 0, 1
 */
uniform float u_low;

/**
 * @label Mid band (300–2k Hz)
 * @default 0.6
 * @range 0, 1
 */
uniform float u_mid;

/**
 * @label High band (2k–8k Hz)
 * @default 0.35
 * @range 0, 1
 */
uniform float u_high;

/**
 * @label Voice activity (eased 0–1)
 * @default 1
 * @range 0, 1
 */
uniform float u_voice;

/**
 * @label Mode (0 listening, 1 transcribing)
 * @default 0
 * @range 0, 1
 */
uniform float u_mode;

/**
 * @label Motion (0 = prefers-reduced-motion)
 * @default 1
 * @range 0, 1
 */
uniform float u_motion;

/**
 * @label Bars
 * @default 30
 * @range 8, 64
 */
uniform float u_bars;

/**
 * @label Bar width (px)
 * @default 3
 * @range 1, 8
 */
uniform float u_barWidth;

/**
 * @label Neon
 * @color
 * @default #6BFF86
 */
uniform vec3 u_neon;

/**
 * @label Hot core
 * @color
 * @default #F1F5F2
 */
uniform vec3 u_core;

/**
 * Device pixels per CSS pixel. Added for the webview: the design shader
 * works in px, and the canvas is drawn at the screen's density.
 * @default 1
 */
uniform float u_dpr;

/**
 * @label Glow margin (px)
 * @default 10
 * @range 0, 24
 */
uniform float u_pad;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise1(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}

float listenAmp(float i, float t, float T) {
  float s = abs(t - 0.5) * 2.0;
  float spec = mix(mix(u_low, u_mid, smoothstep(0.0, 0.5, s)), u_high, smoothstep(0.45, 1.0, s));
  float win = pow(sin(3.14159 * t), 0.75);
  // Decorative rhythm and jitter fade out under reduced motion; the data-driven
  // height (spectrum x level) always stays, since it is functional feedback.
  float syll = mix(0.8, 0.5 + 0.5 * noise1(T * 4.3), u_motion);
  float speed = 3.0 + 10.0 * u_high;
  float jLive = 0.5 * noise1(i * 1.73 + T * speed) + 0.5 * noise1(i * 0.61 - T * speed * 0.7 + 11.0);
  float j = mix(0.55 + 0.35 * hash(i + 3.0), jLive, u_motion);
  float raw = spec * win * u_level * (0.45 + 0.55 * syll) * (0.25 + 0.75 * j);
  float speech = 1.0 - exp(-raw * 3.2);
  float idle = (0.07 + 0.05 * u_motion * sin(T * 2.4 - t * 10.0)) * win;
  return mix(idle, speech, u_voice);
}

float transAmp(float t, float T) {
  // Transcribing: bars settle into a low line, a highlight sweeps across (linear).
  float win = pow(sin(3.14159 * t), 0.5);
  float pos = -0.2 + 1.4 * fract(T * 0.55);
  float sweep = exp(-pow((t - pos) / 0.09, 2.0)) * u_motion;
  return (0.10 + 0.32 * sweep) * win;
}

void main() {
  vec2 p = gl_FragCoord.xy / u_dpr; // u_resolution is in CSS px
  float W = u_resolution.x, H = u_resolution.y;
  float N = floor(u_bars);
  // Bars live inside an inset box so their glow can fade out before the node edge.
  float pad = u_pad;
  float IW = max(W - 2.0 * pad, 1.0);
  float pitch = IW / N;
  float r = min(u_barWidth, pitch * 0.8) * 0.5;
  float idx = floor((p.x - pad) / pitch);
  float T = u_time;

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  float glow = 0.0;

  for (int k = -2; k <= 2; k++) {
    float i = idx + float(k);
    if (i < 0.0 || i >= N) continue;
    float t = (i + 0.5) / N;
    float a = clamp(mix(listenAmp(i, t, T), transAmp(t, T), u_mode), 0.0, 1.0);
    float L = a * max(H * 0.5 - pad * 0.6 - r, 0.0);
    vec2 d = p - vec2(pad + (i + 0.5) * pitch, H * 0.5);
    float sd = length(vec2(d.x, max(abs(d.y) - L, 0.0))) - r;

    float cov = clamp(0.5 - sd * u_dpr, 0.0, 1.0); // edge antialiased over one device px
    float heat = smoothstep(0.15, 0.85, a);
    float vcore = 1.0 - abs(d.y) / (L + r);
    vec3 bc = mix(u_neon * (0.75 + 0.25 * heat), u_core, heat * vcore * 0.75);
    float ba = cov * (0.38 + 0.62 * smoothstep(0.04, 0.45, a));
    col += bc * ba * (1.0 - alpha);
    alpha += ba * (1.0 - alpha);
    glow += exp(-max(sd, 0.0) / (2.0 + 5.0 * a)) * a * 0.22;
  }

  // Soft rounded mask: glow reaches zero before every edge, so no square box shows.
  vec2 q = abs(p - 0.5 * vec2(W, H)) - (0.5 * vec2(W, H) - pad);
  float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float fade = 1.0 - smoothstep(-pad * 0.25, pad * 0.95, outside);
  glow = min(glow, 0.6) * (0.4 + 0.6 * max(u_voice, u_mode)) * fade;
  col += u_neon * glow * (1.0 - alpha);
  alpha += glow * (1.0 - alpha);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
