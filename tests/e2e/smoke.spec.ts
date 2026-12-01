import { expect, test } from "@playwright/test";
import { startFakeLiveServer } from "./fake-live-server.mjs";

let fakeServer: ReturnType<typeof startFakeLiveServer> | undefined;

test.beforeAll(async () => {
  fakeServer = startFakeLiveServer(4199);
});

test.afterAll(async () => {
  if (fakeServer) {
    await fakeServer.close();
  }
});

test.describe("DryRun Production Smoke, Fake Live, Accessibility & Mobile/Tablet QA", () => {
  test("Landing page (/), 20s demo video slot, PWA manifest, and accessibility pass", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page.getByTestId("logged-out-landing")).toBeVisible();
    await expect(page.getByTestId("demo-video-slot")).toBeVisible();

    // Keyboard navigation skip link works from top of document
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /skip to main content/i });
    await expect(skipLink).toBeFocused();

    // Play 20s demo slot and scrub
    const playBtn = page.getByRole("button", { name: /play 20 second demo/i });
    await playBtn.click();
    await expect(page.getByRole("button", { name: /pause 20 second demo/i })).toBeVisible();

    // Manifest is reachable and valid standalone PWA
    const manifestRes = await page.request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.short_name).toBe("DryRun");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    expect(errors).toEqual([]);
  });

  test("Fake Live voice session drives board tools, captions, usage meter, and verify flow", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/session/dijkstra-shortest-path?problem=0");
    await expect(page.getByRole("region", { name: /live tutor captions/i })).toBeVisible();
    await expect(page.getByTestId("live-usage-meter")).toBeVisible();

    // Click mic button to start LiveSession against Fake Live Server
    const voiceBtn = page.getByRole("button", { name: /voice control:/i });
    await voiceBtn.click();

    // Fake Live sends toolCall (board_write_text) + Urdu caption
    await expect(page.getByText(/Fake Live Verified: dist\[B\] = 2, dist\[C\] = 3/)).toBeVisible();
    await expect(page.getByTestId("live-subtitle-text")).toContainText("شاباش");

    // Stop mic session cleanly
    await voiceBtn.click();
    await expect(page.locator("[data-live-status='idle']")).toBeVisible();

    // Toggle text-only fallback mode & verify board continues animating on typed question
    await page.getByRole("button", { name: /open text-only fallback mode/i }).click();
    await page.getByLabel(/ask ustad a question in text mode/i).fill("Explain step 2 in Urdu");
    await page.getByRole("button", { name: /send typed question/i }).click();
    await expect(
      page
        .getByRole("region", { name: "Shared whiteboard paper" })
        .getByText(/Explain step 2 in Urdu/),
    ).toBeVisible();
    await expect(page.getByTestId("live-subtitle-text")).toContainText("Explain step 2 in Urdu");

    // Open practice try box + typed answer fallback and verify a step
    await page.getByRole("button", { name: "Session settings" }).click();
    await page.getByRole("button", { name: "Open Practice Try Zone" }).click();
    await page.getByRole("button", { name: "Typed answer tool" }).first().click();
    const answerBox = page.getByLabel("Typed answer fallback").locator("textarea");
    await answerBox.fill("dist[B] = 2");
    await page.getByRole("button", { name: "Submit step" }).click();
    await expect(page.getByText(/Shabash! Step verified/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("390px Mobile phone QA: zero horizontal overflow and readable subtitles", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto("/");
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(homeOverflow).toBe(false);

    await page.goto("/session/dijkstra-shortest-path?problem=0");
    await expect(page.getByRole("region", { name: /live tutor captions/i })).toBeVisible();
    const sessionOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sessionOverflow).toBe(false);
    await context.close();
  });

  test("1024x1366 iPad Apple Pencil QA: freehand ink stroke and no palm scroll hijack", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1024, height: 1366 },
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/session/dijkstra-shortest-path?problem=0");

    // Enable Draw freely pen mode from PenToolbar
    const freeDrawBtn = page.getByRole("button", { name: "Toggle free-draw mode" });
    await freeDrawBtn.click();

    const inkCanvas = page.getByLabel("Student handwriting ink layer");
    await expect(inkCanvas).toBeVisible();
    const box = await inkCanvas.boundingBox();
    expect(box).not.toBeNull();

    // Verify touch-action: none on drawing surface for Apple Pencil
    const touchAction = await inkCanvas.evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toBe("none");

    // Dispatch simulated Apple Pencil pointer events (pointerType: 'pen')
    await page.evaluate(
      ({ x, y }) => {
        const svg = document.querySelector("[aria-label='Student handwriting ink layer']");
        if (!svg) throw new Error("No ink svg");
        svg.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            pointerId: 77,
            pointerType: "pen",
            pressure: 0.7,
            clientX: x + 60,
            clientY: y + 120,
          }),
        );
        svg.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            pointerId: 77,
            pointerType: "pen",
            pressure: 0.75,
            clientX: x + 150,
            clientY: y + 160,
          }),
        );
        svg.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            pointerId: 77,
            pointerType: "pen",
            clientX: x + 150,
            clientY: y + 160,
          }),
        );
      },
      { x: box!.x, y: box!.y },
    );

    const pathCount = await inkCanvas.locator("path").count();
    expect(pathCount).toBeGreaterThanOrEqual(1);
    await context.close();
  });
});
