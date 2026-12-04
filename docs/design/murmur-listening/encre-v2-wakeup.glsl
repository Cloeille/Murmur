precision highp float;

/** @resolution */
uniform vec2 u_resolution;

/** @time */
uniform float u_time;

/** @label Content */
uniform sampler2D u_obj;

/**
 * @label Shake distance (px)
 * @default 6
 * @range 0, 12
 */
uniform float u_amp;

/**
 * @label Repeat every (s)
 * @default 2.4
 * @range 1, 6
 */
uniform float u_period;

/**
 * @label Motion (0 = prefers-reduced-motion)
 * @default 1
 * @range 0, 1
 */
uniform float u_motion;

/**
 * @label Ring
 * @color
 * @default #F1F5F2
 */
uniform vec3 u_ring;

const float PI = 3.14159265;
// One burst = 6 segments of 80 ms (--duration-micro), like a ringing alarm clock.
const float SEG = 0.08;
const float BURST = 0.48;

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 c = 0.5 * u_resolution;
  float ph = mod(u_time, u_period);
  float inBurst = step(ph, BURST) * u_motion;
  float k = clamp(ph / BURST, 0.0, 1.0);
  float decay = (1.0 - k) * (1.0 - k);

  // Horizontal shake (6px -> 0) plus a small alarm-bell tilt around the center.
  float osc = sin(ph / SEG * PI);
  float dx = u_amp * osc * decay * inBurst;
  float ang = 0.20 * osc * decay * inBurst;
  vec2 q = p - c - vec2(dx, 0.0);
  float cs = cos(-ang), sn = sin(-ang);
  q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y) + c;
  vec4 col = texture2D(u_obj, q / u_resolution);

  // Wake-up ring: one thin ring leaves the orb at the start of each burst.
  float rk = clamp(ph / 0.6, 0.0, 1.0);
  float R0 = 0.5 * min(u_resolution.x, u_resolution.y);
  float rad = R0 + 14.0 * rk;
  float d = abs(length(p - c) - rad);
  float ring = smoothstep(1.6, 0.0, d) * (1.0 - rk) * step(ph, 0.6) * u_motion * 0.7;
  col.rgb += u_ring * ring * (1.0 - col.a);
  col.a += ring * (1.0 - col.a);

  gl_FragColor = col;
}
