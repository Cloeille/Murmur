import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { commands } from "@/bindings";
import { WideSignals, bandsFrom } from "./envelope";
import { MicIcon, MicOffIcon } from "./icons";
import { createSurfaces } from "./surfaces";
import type { Uniforms } from "./uniforms";
import { wake } from "./wakeup";
import "../../assets/fonts/dm-sans/dm-sans.css";
import "../../assets/fonts/ibm-plex-mono/ibm-plex-mono.css";
import "./WidePill.css";

export type WidePhase = "recording" | "transcribing" | "blocked";
export type WideState = "speaking" | "silence" | "transcribing" | "blocked";

/** m:ss, as the design's "0:07". */
export const formatTimer = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

interface Props {
  phase: WidePhase;
  /** The microphone delivers: the timer starts. */
  live: boolean;
  /** The exit runs (150 ms) and the render loop is stopped. */
  leaving: boolean;
  levelsRef: React.RefObject<number[]>;
  reducedMotion: boolean;
  position: "top" | "bottom";
}

/** The Murmur Wide pill, frame "2. Encre v2" of the Murmur Listening design:
 * the orb, a 30-bar live spectrum and a timer; or, with the microphone
 * blocked, the inverted orb, a message and the Allow button. */
export const WidePill: React.FC<Props> = ({
  phase,
  live,
  leaving,
  levelsRef,
  reducedMotion,
  position,
}) => {
  const { t } = useTranslation();
  const pillRef = useRef<HTMLDivElement>(null);
  const orbCanvas = useRef<HTMLCanvasElement>(null);
  const spectrumCanvas = useRef<HTMLCanvasElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const [seconds, setSeconds] = useState(0);
  const [orbFallback, setOrbFallback] = useState(false);
  const startedAt = useRef<number | null>(null);
  const origin = useRef<number | null>(null);
  const blocked = phase === "blocked";
  const transcribing = phase === "transcribing";
  const running = !leaving && !blocked;

  // The timer counts from the first sound of the microphone and stops with
  // the recording.
  useEffect(() => {
    if (!live || transcribing || blocked) return;
    startedAt.current ??= Date.now();
    const tick = () =>
      setSeconds(Math.floor((Date.now() - (startedAt.current ?? 0)) / 1000));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [live, transcribing, blocked]);

  // The render loop. Shaders are stateless: the envelopes and tweens of the
  // motion spec live in `WideSignals`. It ends with the component, with the
  // exit and while blocked, so nothing draws while the overlay is hidden.
  useEffect(() => {
    const pill = pillRef.current;
    const orb = orbCanvas.current;
    const spectrum = spectrumCanvas.current;
    if (!running || !pill || !orb || !spectrum) return;
    const surfaces = createSurfaces(orb, spectrum);
    setOrbFallback(surfaces.orbFallback);
    const signals = new WideSignals();
    const motion = reducedMotion ? 0 : 1;
    // `u_time` counts from the pill's opening and goes on across the switch
    // to Transcribing, as one clock.
    origin.current ??= performance.now();
    const start = origin.current;
    let last = performance.now();
    let state = "";
    let handle = 0;
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const next = signals.step(bandsFrom(levelsRef.current), transcribing, dt);
      const uniforms: Uniforms = {
        time: (now - start) / 1000,
        motion,
        ...next,
      };
      surfaces.draw(uniforms);
      const label =
        next.mode > 0.5
          ? "transcribing"
          : next.voice > 0.5
            ? "speaking"
            : "silence";
      if (label !== state) {
        state = label;
        pill.dataset.state = label;
      }
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(handle);
      surfaces.dispose();
    };
  }, [running, transcribing, reducedMotion, levelsRef]);

  // Mic blocked: the orb's wake-up shake, three bursts, none when reduced.
  useEffect(() => {
    const orb = orbRef.current;
    const ring = ringRef.current;
    if (!blocked || !orb || !ring || reducedMotion) return;
    const origin = performance.now();
    let handle = 0;
    const tick = () => {
      const seconds = Math.max(0, (performance.now() - origin) / 1000);
      const { dx, angle, ring: progress } = wake(seconds, 1);
      orb.style.transform = `translateX(${dx.toFixed(2)}px) rotate(${angle.toFixed(3)}rad)`;
      ring.style.opacity =
        progress === null ? "0" : String(0.7 * (1 - progress));
      ring.style.transform =
        progress === null ? "" : `scale(${1 + (14 * progress * 2) / 52})`;
      if (!leaving && seconds < 3 * 2.4) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(handle);
      orb.style.transform = "";
      ring.style.opacity = "0";
    };
  }, [blocked, leaving, reducedMotion]);

  const status = blocked
    ? t("overlayWide.micBlocked")
    : transcribing
      ? t("overlayWide.transcribing")
      : t("overlayWide.listening");

  const allow = () => {
    commands.openMicrophoneSettings().catch((error: unknown) => {
      console.warn("Opening the microphone settings failed:", error);
    });
  };

  return (
    <div className={`ov-stage wide-stage ${position}`}>
      <div
        ref={pillRef}
        className={`wide-pill${blocked ? " blocked" : ""}${leaving ? " leaving" : ""}`}
        data-state={blocked ? "blocked" : "silence"}
      >
        <span className="wide-sr" role="status">
          {status}
        </span>
        <div ref={orbRef} className={`wide-orb${blocked ? " blocked" : ""}`}>
          {!blocked && (
            <canvas
              ref={orbCanvas}
              className={`wide-orb-canvas${orbFallback ? " fallback" : ""}`}
              aria-hidden="true"
            />
          )}
          {blocked && <span ref={ringRef} className="wide-ring" />}
          {blocked ? <MicOffIcon /> : <MicIcon />}
        </div>
        {blocked ? (
          <>
            <div className="wide-message">
              <span className="wide-title" aria-hidden="true">
                {t("overlayWide.micBlocked")}
              </span>
              <span className="wide-hint">
                {t("overlayWide.micBlockedHint")}
              </span>
            </div>
            <button type="button" className="wide-allow" onClick={allow}>
              <span aria-hidden="true">{t("overlayWide.allow")}</span>
              <span className="wide-sr">{t("overlayWide.allowLabel")}</span>
            </button>
          </>
        ) : (
          <>
            <canvas
              ref={spectrumCanvas}
              className="wide-spectrum"
              aria-hidden="true"
            />
            <span className="wide-timer" aria-hidden="true">
              {formatTimer(seconds)}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
