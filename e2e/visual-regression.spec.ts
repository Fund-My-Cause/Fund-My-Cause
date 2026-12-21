import { test, expect, type Page } from "../fixtures/wallet";

/**
 * Issue #724 – Visual regression tests for key pages.
 * Overlap reduced under issue #1924.
 *
 * Scope split with `components-visual-regression.spec.ts`:
 * - Component-level snapshots (Button, Card, Modal, Select, Input) live in
 *   `components-visual-regression.spec.ts` and are the primary regression net.
 * - This file keeps page-level snapshots for KEY PAGES ONLY: home (desktop +
 *   mobile), campaigns list and campaign detail. The dashboard is wallet-gated
 *   and the analytics page is chart/canvas-driven, so both are excluded here;
 *   their layouts are covered by component snapshots and functional specs.
 *
 * Baselines are stored under `e2e/snapshots/` (see playwright.config.ts).
 * To update baselines intentionally run:
 *   npx playwright test visual-regression --update-snapshots --project=chromium
 *
 * Unintended visual changes fail CI (threshold: 0.2 % of pixels).
 */

const THRESHOLD = 0.002; // 0.2 % pixel-diff threshold

/**
 * Dynamic regions that change between runs (countdowns, live wallet address,
 * funding progress, timestamps, charts). Masked on every page-level snapshot
 * so the baseline only reflects static layout and styling.
 */
function dynamicRegionMasks(page: Page) {
  return [
    page.locator("[data-testid='countdown-timer']"),
    page.locator("[data-testid='wallet-address']"),
    page.locator("[data-testid='chart']"),
    page.locator("[role='progressbar']"),
    page.locator("canvas"),
    page.locator("time"),
  ];
}

test.describe("Visual Regression – key pages", () => {
  // ── Home page ────────────────────────────────────────────────────────────
  test("home page matches baseline", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveScreenshot("home.png", {
      fullPage: true,
      maxDiffPixelRatio: THRESHOLD,
      mask: dynamicRegionMasks(page),
    });
  });

  // ── Campaigns list ────────────────────────────────────────────────────────
  test("campaigns list page matches baseline", async ({ page }) => {
    await page.goto("/campaigns");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveScreenshot("campaigns.png", {
      fullPage: true,
      maxDiffPixelRatio: THRESHOLD,
      mask: dynamicRegionMasks(page),
    });
  });

  // ── Campaign detail ───────────────────────────────────────────────────────
  // Requires at least one campaign in the test environment (the same
  // precondition as contribution-flow.spec.ts). A missing campaign fails the
  // test instead of silently skipping it (issue #1925).
  test("campaign detail page matches baseline", async ({ page }) => {
    await page.goto("/campaigns");
    await page.waitForLoadState("networkidle");

    const firstLink = page.locator("a[href*='/campaigns/']").first();
    await expect(firstLink).toBeVisible({ timeout: 10_000 });
    const href = await firstLink.getAttribute("href");
    expect(href, "first campaign link must have an href").toBeTruthy();

    await page.goto(href!);
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveScreenshot("campaign-detail.png", {
      fullPage: true,
      maxDiffPixelRatio: THRESHOLD,
      mask: dynamicRegionMasks(page),
    });
  });

  // ── Mobile viewport – home page ──────────────────────────────────────────
  test("home page matches baseline on mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveScreenshot("home-mobile.png", {
      fullPage: true,
      maxDiffPixelRatio: THRESHOLD,
      mask: dynamicRegionMasks(page),
    });
  });
});
