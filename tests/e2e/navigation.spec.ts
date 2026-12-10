import { test, expect } from "@playwright/test";

// Read-only: relies on the seeded categories (npm run seed).
test.describe("category navigation (desktop)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("mega menu opens, switches category and navigates", async ({ page }) => {
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "All Categories" });
    const menu = page.locator("#category-menu");
    await trigger.click();
    await expect(menu).toBeVisible();
    await menu.getByRole("tab", { name: "Lighting" }).hover();
    await menu.getByRole("link", { name: "LED Bulbs" }).click();
    await page.waitForURL("**/category/led-bulbs");
    await expect(menu).toHaveCount(0);
  });

  test("hovering a category opens its panel; leaving closes it", async ({ page }) => {
    await page.goto("/");
    const menu = page.locator("#category-menu");
    await page.getByRole("navigation", { name: "Product categories" }).getByRole("link", { name: "Home Appliances" }).hover();
    await expect(menu.getByRole("link", { name: "Refrigerators" })).toBeVisible();
    await menu.getByRole("link", { name: "Refrigerators" }).hover();
    await page.waitForTimeout(400);
    await expect(menu).toBeVisible();
    await page.mouse.move(640, 790);
    await expect(menu).toHaveCount(0);
  });

  test("is keyboard operable", async ({ page }) => {
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "All Categories" });
    const menu = page.locator("#category-menu");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("tab", { name: "Electronics" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("link", { name: "Wires & Cables" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

test.describe("category navigation (mobile)", () => {
  test.use({ viewport: { width: 375, height: 700 }, hasTouch: true });

  test("drills down, goes back and navigates", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).tap();
    const menu = page.getByRole("dialog");
    await menu.getByRole("button", { name: "Kitchen Appliances" }).tap();
    await expect(menu.getByRole("link", { name: "Rice Cookers" })).toBeVisible();
    await expect(menu.getByRole("button", { name: "Lighting" })).toHaveCount(0);
    await menu.getByRole("button", { name: "Back to All categories" }).tap();
    await expect(menu.getByRole("button", { name: "Kitchen Appliances" })).toBeFocused();
    await menu.getByRole("button", { name: "Lighting" }).tap();
    await menu.getByRole("link", { name: "Tube Lights" }).tap();
    await page.waitForURL("**/category/tube-lights");
    await expect(menu).toHaveCount(0);
  });
});
