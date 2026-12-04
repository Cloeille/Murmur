import { expect, test, type Page } from "@playwright/test";
import { dispatch, openOverlay, WIDE_WINDOW } from "./overlayHarness";

const outputDir = process.env.MURMUR_SCREENSHOT_DIR;

// The window is transparent; a light grey shows the shadow. MURMUR_BOARD=black
// gives the design board's own black, for side-by-side boards.
const BOARD = process.env.MURMUR_BOARD ?? "rgb(236 238 237)";

// The design frame's own uniforms: u_level .7, u_low .8, u_mid .6, u_high
// .35. The page takes level from buckets 1-4, low from 0-4, mid from 5-10 and
// high from 11-15 of the 16 `mic-level` buckets; bucket 0 is 1.2 so that the
// mean of buckets 0-4 is exactly .8.
const SPEAKING = [
  1.2,
  ...Array(4).fill(0.7),
  ...Array(6).fill(0.6),
  ...Array(5).fill(0.35),
];
const SILENCE = Array(16).fill(0);

// The shader time (`u_time`, seconds since the pill opened) each design
// render was taken at, found by fitting the shader's maths to its bar heights.
// Speaking is any moment; the idle bars of Silence swing with sin(2.4 T) and the orb breathes with sin(2 T), both zero at T = 5 pi, and the
// sweep of Transcribing starts at fract(0.55 T) = 0, so they are whole
// periods (2.618 s and 1.818 s) apart from zero. All are at least 8 s: the
// timer starts eight seconds before the end, and time does not run backwards.
const AT = {
  speaking: 14.2,
  silence: 15.708,
  transcribing: 9.091,
  reduced: 9,
};

test.describe("Murmur Wide screenshots", () => {
  test.skip(!outputDir, "Set MURMUR_SCREENSHOT_DIR to capture screenshots");
  test.use({ viewport: WIDE_WINDOW, deviceScaleFactor: 2 });

  // The harness's `dispatch` waits for a frame, and the frames are the
  // test's here: this one does not.
  const send = (page: Page, event: string, payload?: unknown) =>
    page.evaluate(
      ([name, value]) => window.overlayHarness.dispatch(name as string, value),
      [event, payload] as const,
    );

  /** The overlay on a clock the test drives frame by frame, so that a
   * render does not depend on the machine's speed: `performance.now`,
   * `Date.now` and `requestAnimationFrame` stand still until `step` runs the
   * queued frame callbacks at 60 fps. Shows the pill, feeds `levels`, and
   * plays the shader to `seconds` (`u_time`). Every recording state reads
   * 0:07, as in the design: the microphone is ready seven seconds before. */
  const render = async (
    page: Page,
    options: {
      levels: number[];
      seconds: number;
      transcribing?: boolean;
      language?: string;
      blocked?: boolean;
    },
  ) => {
    const step = (milliseconds: number) =>
      page.evaluate(
        (ms) => (window as unknown as { step(ms: number): void }).step(ms),
        milliseconds,
      );
    await openOverlay(page, {
      overlayStyle: "wide",
      appLanguage: options.language,
    });
    await page.evaluate(
      (background) => (document.body.style.background = background),
      BOARD,
    );
    await page.evaluate(() => document.fonts.ready);
    // The frame clock is the test's from here on.
    await page.evaluate(() => {
      const nativeFrame = window.requestAnimationFrame.bind(window);
      let now = 0;
      let queue: FrameRequestCallback[] = [];
      performance.now = () => now;
      Date.now = () => 1_800_000_000_000 + now;
      window.requestAnimationFrame = (callback) => queue.push(callback);
      window.cancelAnimationFrame = () => undefined;
      Object.assign(window, {
        // The screenshot waits for real frames.
        thaw: () => {
          window.requestAnimationFrame = nativeFrame;
          queue.splice(0).forEach((callback) => nativeFrame(callback));
        },
        // The clock jumps: no frame between, the shader is stateless in time.
        jump: (milliseconds: number) => {
          now += milliseconds;
        },
        step: (milliseconds: number) => {
          const end = now + milliseconds;
          while (now < end) {
            now = Math.min(end, now + 1000 / 60);
            const frame = queue;
            queue = [];
            frame.forEach((callback) => callback(now));
          }
        },
      });
    });
    await send(page, "show-overlay", "recording");
    await step(100);
    await expect(page.locator(".wide-pill")).toBeVisible();
    await send(page, "mic-level", options.levels);
    const total = Math.round(
      (process.env.MURMUR_AT
        ? Number(process.env.MURMUR_AT)
        : options.seconds) * 1000,
    );
    const jump = (ms: number) =>
      page.evaluate(
        (value) =>
          (window as unknown as { jump(ms: number): void }).jump(value),
        ms,
      );
    // The shader clock runs from the pill's opening, the timer from the
    // microphone: ready eight seconds before the end of the clock, so every
    // state reads 0:07 as the design does.
    await jump(total - 8000);
    await send(page, "recording-ready");
    // The timer takes its start from the clock once React has run.
    await expect(page.locator(".wide-timer")).toHaveText("0:00");
    await jump(7000 - 100);
    await step(150);
    // The timer ticks on a real interval: wait for it to read the clock.
    await expect(page.locator(".wide-timer")).toHaveText("0:07");
    if (options.transcribing) {
      await send(page, "show-overlay", "transcribing");
    }
    if (options.blocked) {
      await send(page, "show-overlay-mic-blocked");
    }
    await step(900);
  };

  const shot = async (page: Page, name: string) => {
    await page.evaluate(() => (window as unknown as { thaw(): void }).thaw());
    await page.screenshot({ path: `${outputDir}/murmur-wide-${name}.png` });
  };
  test("speaking", async ({ page }) => {
    await render(page, { levels: SPEAKING, seconds: AT.speaking });
    await expect(page.locator(".wide-pill")).toHaveAttribute(
      "data-state",
      "speaking",
    );
    await shot(page, "speaking");
  });

  test("silence", async ({ page }) => {
    await render(page, { levels: SILENCE, seconds: AT.silence });
    await shot(page, "silence");
  });

  test("transcribing", async ({ page }) => {
    await render(page, {
      levels: SILENCE,
      seconds: AT.transcribing,
      transcribing: true,
    });
    await shot(page, "transcribing");
  });

  test("reduced-motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await render(page, { levels: SPEAKING, seconds: AT.reduced });
    await shot(page, "reduced-motion");
  });

  test("mic-blocked", async ({ page }) => {
    // In French, as the design's strings.
    await render(page, {
      levels: SILENCE,
      seconds: 9,
      language: "fr",
      blocked: true,
    });
    await expect(
      page.getByRole("button", { name: "Autoriser l'accès au micro" }),
    ).toBeVisible();
    await shot(page, "mic-blocked");
  });
});
