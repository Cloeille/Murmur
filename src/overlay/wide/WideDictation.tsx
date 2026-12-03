import { listen } from "@tauri-apps/api/event";
import React, { useEffect, useState } from "react";
import { WidePill } from "./WidePill";

/** The dictation of the Murmur Wide style. It also hears the (future)
 * `show-overlay-mic-blocked` event, which turns the pill into the Mic
 * blocked one; nothing in the backend sends it yet. */
const WideDictation: React.FC<{
  position: "top" | "bottom";
  transcribing: boolean;
  live: boolean;
  leaving: boolean;
  levelsRef: React.RefObject<number[]>;
  reducedMotion: boolean;
}> = ({ position, transcribing, ...rest }) => {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let gone = false;
    let unlisten: (() => void) | null = null;
    void listen("show-overlay-mic-blocked", () => setBlocked(true)).then(
      (stop) => {
        if (gone) stop();
        else unlisten = stop;
      },
      () => undefined,
    );
    return () => {
      gone = true;
      unlisten?.();
    };
  }, []);

  return (
    <WidePill
      {...rest}
      position={position}
      phase={blocked ? "blocked" : transcribing ? "transcribing" : "recording"}
    />
  );
};

export default WideDictation;
