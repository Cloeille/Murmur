// Verbatim copy of docs/design/murmur-listening/encre-v2-orb.glsl.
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
 * @label Deep
 * @color
 * @default #196335
 */
uniform vec3 u_deep;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float noise1(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash(i), hash(i + 1.0), f);
}

void main() {
  vec2 c = (gl_FragCoord.xy - 0.5 * u_resolution) / (0.5 * min(u_resolution.x, u_resolution.y));
  float r = length(c);
  float aa = 2.0 / min(u_resolution.x, u_resolution.y);
  float T = u_time;
  float env = u_voice * u_level * mix(0.8, 0.55 + 0.45 * noise1(T * 4.3), u_motion) * (1.0 - u_mode);

  // Radius tracks the voice level (functional); idle breathing is decorative.
  float R = 0.9 + 0.08 * env + 0.02 * u_motion * sin(T * 2.0) * (1.0 - u_voice);
  float disc = smoothstep(R + aa, R - aa, r);

  float light = clamp(0.55 + 0.45 * dot(normalize(c + 1e-4), vec2(-0.55, 0.65)) * smoothstep(0.0, R, r), 0.0, 1.0);
  vec3 col = mix(u_deep, u_neon, 0.6 + 0.4 * light);

  // Listening: ripples travel outward. Transcribing: they slowly flow inward.
  float dir = mix(1.0, -0.5, u_mode);
  float speed = (4.0 + 6.0 * env) * dir;
  float rings = 0.5 + 0.5 * sin(r * 16.0 - T * speed);
  float amp = max(env, 0.45 * u_mode) * u_motion;
  rings = pow(rings, 6.0) * smoothstep(R, 0.25, r) * amp;
  col = mix(col, u_core, rings * 0.45);

  float spec = exp(-dot(c - vec2(-0.3, 0.45), c - vec2(-0.3, 0.45)) * 6.0);
  col += u_core * spec * 0.18;
  col += u_core * smoothstep(R - 0.18, R, r) * disc * 0.15 * (0.5 + env);

  gl_FragColor = vec4(col * disc, disc);
}
