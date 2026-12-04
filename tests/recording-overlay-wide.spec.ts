import { expect, test, type Page } from "@playwright/test";
import { dispatch, openOverlay, WIDE_WINDOW } from "./overlayHarness";

const LOUD = Array(16).fill(0.9);
const QUIET = Array(16).fill(0);

const open = async (page: Page) => {
  await page.setViewportSize(WIDE_WINDOW);
  await openOverlay(page, { overlayStyle: "wide" });
  await page.evaluate(() => document.fonts.ready);
};

const start = async (page: Page) => {
  await dispatch(page, "show-overlay", "recording");
  await dispatch(page, "recording-ready");
  await expect(page.locator(".wide-pill")).toBeVisible();
};

const state = (page: Page) =>
  page.locator(".wide-pill").getAttribute("data-state");

/** Canvas frames: the spectrum's pixels at two moments. */
const spectrumPixels = (page: Page) =>
  page.locator(".wide-spectrum").evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d")!;
    context.drawImage(canvas, 0, 0);
    return context.getImageData(0, 0, copy.width, copy.height).data.join(",");
  });

const litHeight = (page: Page) =>
  page.locator(".wide-spectrum").evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d")!;
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    // The middle column band: height of the pixels that are clearly drawn.
    const x = Math.floor(copy.width / 2);
    let top = copy.height;
    let bottom = 0;
    for (let y = 0; y < copy.height; y++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (data[(y * copy.width + x + dx) * 4 + 3] > 140) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    return Math.max(0, bottom - top);
  });

test("speaking: the pill fits its window and the spectrum follows the voice", async ({
  page,
}) => {
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);

  await expect(page.getByRole("status")).toHaveText("Murmur is listening");
  await expect.poll(() => state(page)).toBe("speaking");
  const box = await page.locator(".wide-pill").boundingBox();
  expect(box!.width).toBe(381);
  expect(box!.height).toBe(72);
  // Centred in the window, which is as wide as the 395 Mic blocked pill
  // plus 24 on each side.
  expect(box).toMatchObject({ x: 31, y: 16 });
  expect(box!.x + box!.width).toBe(WIDE_WINDOW.width - 31);
  expect(box!.y + box!.height).toBe(WIDE_WINDOW.height - 56);
  await expect(page.locator(".wide-spectrum")).toHaveJSProperty(
    "width",
    220 * ((await page.evaluate(() => devicePixelRatio)) || 1),
  );
  await expect.poll(() => litHeight(page)).toBeGreaterThan(20);
  await expect(page.locator(".ov-orb")).toHaveCount(0);
  await expect(page.locator(".ov-live-text")).toHaveCount(0);
});

test("the pill's shadow and glow are not clipped by the window", async ({
  page,
}) => {
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);
  await page.waitForTimeout(500);
  // A transparent window over a transparent page: the edge rows and
  // columns must be (almost) fully transparent, so the shadow dies out
  // inside the window instead of ending in a seam.
  await page.addStyleTag({
    content: "html, body { background: transparent !important; }",
  });
  const png = await page.screenshot({ omitBackground: true });
  const edges = await page.evaluate(async (data) => {
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
    );
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data: px } = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const alpha = (x: number, y: number) => px[(y * canvas.width + x) * 4 + 3];
    let max = { bottom: 0, top: 0, left: 0, right: 0 };
    for (let x = 0; x < canvas.width; x++) {
      max.top = Math.max(max.top, alpha(x, 0));
      max.bottom = Math.max(max.bottom, alpha(x, canvas.height - 1));
    }
    for (let y = 0; y < canvas.height; y++) {
      max.left = Math.max(max.left, alpha(0, y));
      max.right = Math.max(max.right, alpha(canvas.width - 1, y));
    }
    // And the shadow really is drawn below the pill.
    const below = alpha(Math.floor(canvas.width / 2), canvas.height - 56 + 12);
    return { ...max, below };
  }, png.toString("base64"));
  // The tails of the blurs are under 4 % (10 / 255) at the very edge:
  // no seam, only the last whisper of the gaussian.
  expect(edges.bottom).toBeLessThanOrEqual(10);
  expect(edges.top).toBeLessThanOrEqual(10);
  expect(edges.left).toBeLessThanOrEqual(10);
  expect(edges.right).toBeLessThanOrEqual(10);
  expect(edges.below).toBeGreaterThan(10);
});

test("the timer reads m:ss in a monospace face", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await open(page);
  await start(page);
  await expect(page.locator(".wide-timer")).toHaveText("0:00");
  await page.clock.fastForward(67_000);
  await expect(page.locator(".wide-timer")).toHaveText("1:07");
  expect(
    await page
      .locator(".wide-timer")
      .evaluate((timer) => getComputedStyle(timer).fontFamily),
  ).toContain("IBM Plex Mono");
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.fonts].some(
          (face) =>
            face.family.includes("IBM Plex Mono") && face.status === "loaded",
        ),
      ),
    )
    .toBe(true);
});

test("silence: the bars fall to the idle line", async ({ page }) => {
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);
  await expect.poll(() => state(page)).toBe("speaking");
  const loud = await litHeight(page);

  await dispatch(page, "mic-level", QUIET);
  await expect.poll(() => state(page)).toBe("silence");
  await expect.poll(() => litHeight(page)).toBeLessThan(loud / 2);
  await expect(page.getByRole("status")).toHaveText("Murmur is listening");
});

test("transcribing: the status changes and the timer stops", async ({
  page,
}) => {
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);
  await dispatch(page, "show-overlay", "transcribing");

  await expect(page.getByRole("status")).toHaveText("Transcribing…");
  await expect.poll(() => state(page)).toBe("transcribing");
  const before = await page.locator(".wide-timer").textContent();
  await page.waitForTimeout(1200);
  expect(await page.locator(".wide-timer").textContent()).toBe(before);
  // The sweep moves, so the pixels change while it transcribes.
  const a = await spectrumPixels(page);
  await expect.poll(async () => (await spectrumPixels(page)) !== a).toBe(true);
});

test("reduced motion: opacity-only enter, no decorative motion, bars still follow the voice", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);
  await expect.poll(() => state(page)).toBe("speaking");

  const animation = await page
    .locator(".wide-pill")
    .evaluate((pill) => getComputedStyle(pill).animationName);
  expect(animation).toBe("wide-in");
  const keyframes = await page.evaluate(() =>
    [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .flatMap((rule) =>
        rule instanceof CSSMediaRule ? [...rule.cssRules] : [rule],
      )
      .filter(
        (rule): rule is CSSKeyframesRule =>
          rule instanceof CSSKeyframesRule && rule.name === "wide-in",
      )
      .map((rule) => rule.cssText),
  );
  // The media query's keyframes come last and win: opacity only.
  expect(keyframes[keyframes.length - 1]).not.toMatch(/scale|translate|blur/);
  // With u_motion 0 the same data gives the same picture, frame after frame.
  await expect.poll(() => litHeight(page)).toBeGreaterThan(20);
  // Once the envelopes have settled, the picture no longer changes.
  let previous = "";
  await expect
    .poll(async () => {
      const current = await spectrumPixels(page);
      const still = current === previous;
      previous = current;
      await page.waitForTimeout(150);
      return still;
    })
    .toBe(true);
});

test("mic blocked: message, Allow button, and the shake", async ({ page }) => {
  await open(page);
  await start(page);
  // Sampled from the event on: the first burst lasts 480 ms.
  const shiftsPromise = page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen = new Set<string>();
        window.overlayHarness.dispatch("show-overlay-mic-blocked", undefined);
        const start = performance.now();
        requestAnimationFrame(function sample(now) {
          const orb = document.querySelector<HTMLElement>(".wide-orb.blocked");
          if (orb) seen.add(orb.style.transform);
          if (now - start < 700) requestAnimationFrame(sample);
          else resolve([...seen]);
        });
      }),
  );

  await expect(page.getByRole("status")).toHaveText("Microphone blocked");
  await expect(page.locator(".wide-hint")).toHaveText(
    "Murmur can't access the microphone",
  );
  await expect(page.locator(".wide-spectrum")).toHaveCount(0);
  await expect(page.locator(".wide-timer")).toHaveCount(0);
  const allow = page.getByRole("button", { name: "Allow microphone access" });
  await expect(allow).toBeVisible();
  await expect(allow).toHaveText("AllowAllow microphone access");
  const box = await page.locator(".wide-pill").boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(WIDE_WINDOW.width);
  expect(
    await page.locator(".wide-pill").evaluate((pill) => {
      const outer = pill.getBoundingClientRect();
      return [...pill.children].every(
        (child) => child.getBoundingClientRect().right <= outer.right,
      );
    }),
  ).toBe(true);

  // The orb shakes sideways during the first burst (480 ms).
  expect((await shiftsPromise).length).toBeGreaterThan(5);

  await allow.click();
  expect(
    await page.evaluate(() => window.overlayHarness.microphoneSettingsCalls()),
  ).toBe(1);
});

test("mic blocked under reduced motion does not shake", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await start(page);
  await dispatch(page, "show-overlay-mic-blocked");
  await expect(
    page.getByRole("button", { name: "Allow microphone access" }),
  ).toBeVisible();
  await page.waitForTimeout(300);
  expect(
    await page
      .locator(".wide-orb")
      .evaluate((orb: HTMLElement) => orb.style.transform),
  ).toBe("");
});

test("no animation frame runs once the overlay is hidden", async ({ page }) => {
  await open(page);
  await start(page);
  await dispatch(page, "mic-level", LOUD);
  await page.evaluate(() => {
    const native = window.requestAnimationFrame.bind(window);
    let frames = 0;
    Object.assign(window, { wideFrames: () => frames });
    window.requestAnimationFrame = (callback) =>
      native((time) => {
        frames += 1;
        callback(time);
      });
  });
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() =>
      (window as never as { wideFrames(): number }).wideFrames(),
    ),
  ).toBeGreaterThan(3);

  await dispatch(page, "hide-overlay");
  await expect(page.locator(".wide-pill")).toHaveCount(0);
  const frames = () =>
    page.evaluate(() =>
      (window as never as { wideFrames(): number }).wideFrames(),
    );
  const after = await frames();
  await page.waitForTimeout(300);
  expect(await frames()).toBe(after);
});

test("the other styles keep their own pill", async ({ page }) => {
  await page.setViewportSize(WIDE_WINDOW);
  await openOverlay(page, { overlayStyle: "minimal" });
  await dispatch(page, "show-overlay", "recording");
  await expect(page.locator(".ov-orb")).toBeVisible();
  await expect(page.locator(".wide-pill")).toHaveCount(0);
});

test("mic blocked: the orb sits in the pill's left padding, clear of the text", async ({
  page,
}) => {
  await open(page);
  await start(page);
  await dispatch(page, "show-overlay-mic-blocked");
  await expect(page.locator(".wide-pill.blocked")).toBeVisible();
  // Past the first shake burst, which moves the orb by up to 6px.
  await page.waitForTimeout(700);
  const boxes = await page.evaluate(() => {
    const box = (selector: string) => {
      const { x, y, width, height } = document
        .querySelector(selector)!
        .getBoundingClientRect();
      return { x, y, width, height, right: x + width, bottom: y + height };
    };
    return {
      pill: box(".wide-pill"),
      orb: box(".wide-orb"),
      title: box(".wide-title"),
      hint: box(".wide-hint"),
      allow: box(".wide-allow"),
    };
  });
  const { pill, orb, title, hint, allow } = boxes;
  expect(pill.width).toBe(395);
  expect(Math.abs(orb.x - (pill.x + 10))).toBeLessThanOrEqual(1);
  expect(orb.y).toBeGreaterThanOrEqual(pill.y);
  expect(orb.bottom).toBeLessThanOrEqual(pill.bottom);
  for (const text of [title, hint]) {
    expect(text.x).toBeGreaterThanOrEqual(orb.right);
  }
  expect(allow.right).toBeLessThanOrEqual(pill.right);
  // Left of the orb there is only the pill's padding.
  expect(orb.x - pill.x).toBeLessThanOrEqual(11);
});
