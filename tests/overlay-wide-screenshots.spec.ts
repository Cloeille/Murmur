import { expect, test, type Page } from "@playwright/test";
import { dispatch, openOverlay, WIDE_WINDOW } from "./overlayHarness";

const outputDir = process.env.MURMUR_SCREENSHOT_DIR;

// The window is transparent; a light grey shows the shadow. MURMUR_BOARD=black
// gives the design board's own black, for side-by-side boards.
const BOARD = process.env.MURMUR_BOARD ?? "rgb(236 238 237)";

// Bands of the design's default frame: level .7, low .8, mid .6, high .35.
const SPEAKING = [
  ...Array(5).fill(0.8),
  ...Array(6).fill(0.6),
  ...Array(5).fill(0.35),
];
const SILENCE = Array(16).fill(0);

test.describe("Murmur Wide screenshots", () => {
  test.skip(!outputDir, "Set MURMUR_SCREENSHOT_DIR to capture screenshots");
  test.use({ viewport: WIDE_WINDOW, deviceScaleFactor: 2 });

  const open = async (page: Page) => {
    await openOverlay(page, { overlayStyle: "wide" });
    await page.evaluate(
      (background) => (document.body.style.background = background),
      BOARD,
    );
    await page.evaluate(() => document.fonts.ready);
    await dispatch(page, "show-overlay", "recording");
    await dispatch(page, "recording-ready");
    await expect(page.locator(".wide-pill")).toBeVisible();
    // Every recording state reads 0:07, as in the design: the clock jumps
    // seven seconds ahead and stands still.
    await page.evaluate(() => {
      const frozen = Date.now() + 7000;
      Date.now = () => frozen;
    });
    await page.waitForTimeout(400);
  };

  // The levels are fed at the host's rate, as the backend does.
  const feed = (page: Page, levels: number[]) =>
    page.evaluate((values) => {
      window.setInterval(
        () => window.overlayHarness.dispatch("mic-level", values),
        33,
      );
    }, levels);

  const shot = (page: Page, name: string) =>
    page.screenshot({ path: `${outputDir}/murmur-wide-${name}.png` });

  test("speaking", async ({ page }) => {
    await open(page);
    await feed(page, SPEAKING);
    await expect(page.locator(".wide-pill")).toHaveAttribute(
      "data-state",
      "speaking",
    );
    await page.waitForTimeout(700);
    await shot(page, "speaking");
  });

  test("silence", async ({ page }) => {
    await open(page);
    await feed(page, SILENCE);
    await page.waitForTimeout(700);
    await shot(page, "silence");
  });

  test("transcribing", async ({ page }) => {
    await open(page);
    await feed(page, SPEAKING);
    await page.waitForTimeout(400);
    await dispatch(page, "show-overlay", "transcribing");
    await page.waitForTimeout(700);
    await shot(page, "transcribing");
  });

  test("reduced-motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await feed(page, SPEAKING);
    await page.waitForTimeout(700);
    await shot(page, "reduced-motion");
  });

  test("mic-blocked", async ({ page }) => {
    await open(page);
    await dispatch(page, "show-overlay-mic-blocked");
    await expect(
      page.getByRole("button", { name: "Allow microphone access" }),
    ).toBeVisible();
    await page.waitForTimeout(1000);
    await shot(page, "mic-blocked");
  });
});
