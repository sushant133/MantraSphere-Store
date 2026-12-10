import { test, expect, type Page } from "@playwright/test";

// Read-only: relies on the seeded categories and sample products (npm run seed -- --samples).
const PAGES = ["/", "/products", "/category/kitchen-appliances", "/products/panasonic-1-8l-electric-rice-cooker", "/offers", "/flash-sale", "/cart", "/pages/contact-us", "/login", "/register"];

/** Scrolls through the page so lazy images load, then returns the ones that did not. */
async function brokenImages(page: Page) {
  return page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    const shown = [...document.images].filter((i) => i.getClientRects().length > 0);
    await Promise.all(shown.map((i) => (i.loading = "eager") && i.decode().catch(() => {})));
    return shown.filter((i) => !i.naturalWidth).map((i) => i.src);
  });
}

for (const [device, width, height] of [["phone", 360, 740], ["tablet", 768, 1024], ["laptop", 1024, 768], ["desktop", 1440, 900]] as const) {
  test(`${device}: every image loads and nothing overflows`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const failed: string[] = [];
    page.on("response", (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
    for (const path of PAGES) {
      await page.goto(path);
      expect(await brokenImages(page), path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} overflow`).toBeLessThanOrEqual(0);
    }
    expect(failed).toEqual([]);
  });
}

test("categories and products without uploads use a relevant photo, labelled on the product page", async ({ page }) => {
  await page.goto("/products/panasonic-1-8l-electric-rice-cooker");
  await expect(page.locator('main img[src="/stock/rice-cookers.webp"]').first()).toBeVisible();
  await expect(page.getByText("Illustrative photo.")).toBeVisible();
});

test("an image that fails to load is replaced by a placeholder", async ({ page }) => {
  await page.route("**/stock/rice-cookers.webp", (r) => r.abort());
  await page.goto("/products/panasonic-1-8l-electric-rice-cooker");
  await expect(page.getByRole("img", { name: /Rice Cooker/ }).first()).toBeVisible();
  await expect(page.locator('main img[src="/stock/rice-cookers.webp"]')).toHaveCount(0);
});
