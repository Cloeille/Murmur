# Encre v2 — motion & data contract

Shaders: `encre-v2-spectrum.glsl`, `encre-v2-orb.glsl`. Shaders are stateless; all smoothing happens app-side before setting uniforms.

## Uniforms

| Uniform | Source | Smoothing (app-side) |
|---|---|---|
| `u_level` | RMS 0–1 | attack ~80 ms, release ~250 ms (one-pole envelope) |
| `u_low` / `u_mid` / `u_high` | band energy 80–300 Hz / 300–2k Hz / 2k–8k Hz, normalized 0–1 | same envelope as `u_level` |
| `u_voice` | VAD 0/1 | tween 250 ms, `ease-in-out`, symmetric both ways |
| `u_mode` | 0 listening → 1 transcribing (shortcut released) | tween 250 ms, `ease-in-out` |
| `u_motion` | `1` normally, `0` when `prefers-reduced-motion: reduce` | set once, re-read on media-query change |
| `u_neon`, `u_core`, `u_deep` | bound to `$murmur-neon`, `$murmur-mist`, `$murmur-mid` | — |

Under `u_motion = 0`, decorative motion (syllable rhythm, jitter, idle breathing, orb ripples, transcribing sweep) stops; bar height still tracks the voice data because it is functional feedback.

## Overlay enter / exit

| Phase | Duration | Easing | From |
|---|---|---|---|
| Enter | 250 ms (`--duration-fast`) | `cubic-bezier(0.22, 1, 0.36, 1)` | scale 0.97, blur 2px, opacity 0, translateY −8px |
| Exit | 150 ms (`--duration-quick`) | `cubic-bezier(0.22, 1, 0.36, 1)` | to opacity 0, scale 0.99 — no bounce, no delay |

Reduced motion: enter/exit become opacity-only crossfades at the same durations.

## States (canvas frame `2. Encre v2`)

- Speaking (`u_voice 1`) · Silence (`u_voice 0`) · Transcribing (`u_mode 1`) · Reduced motion (`u_motion 0`) · Mic blocked.

## Mic blocked — wake-up shake

No red: the error stays in the murmur palette and is carried by the inverted orb (mist on ink), the `mic-off` icon and the text. Primary action "Autoriser" uses the neon button style of the site.

Shader effect `encre-v2-wakeup.glsl` on the orb (`u_obj = pencil:object`):

| Parameter | Value |
|---|---|
| Burst | 6 segments × 80 ms (`--duration-micro`) = 480 ms, decaying |
| Distance | 6 px (`--distance-small`, error shake) + ±11° bell tilt |
| Repeat | every 2.4 s (`u_period`) until the user acts; app should stop after ~3 bursts |
| Wake-up ring | one thin mist ring leaves the orb in 600 ms at each burst |
| Reduced motion | `u_motion = 0`: no shake, no ring; state still clear via icon + text |

## Accessibility (for implementation)

- Stable `role="status"` region announcing "Murmur écoute" / "Transcription…" / "Micro bloqué".
- Mic blocked "Autoriser" button: accessible name "Autoriser l’accès au micro", visible focus ring.
- Timer uses a monospace font (no layout shift).
