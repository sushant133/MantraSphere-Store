import { test, expect } from "@playwright/test";

// Runs only when the demo website is enabled (DEMO_MODE=true).
test.skip(process.env.DEMO_MODE !== "true", "demo mode off");

test.describe("demo website logins", () => {
  test("customer login page shows demo login, has no password reset, and it works", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Forgot password?")).toHaveCount(0);
    await expect(page.getByText(process.env.DEMO_CUSTOMER_EMAIL!)).toBeVisible();
    await page.getByRole("button", { name: "Use this login" }).click();
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL("**/account");
    await expect(page.getByText(process.env.DEMO_CUSTOMER_EMAIL!)).toBeVisible();
  });

  test("password reset pages are disabled", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/reset-password?token=abcdefghijklmnopqrstuvwxyz");
    await expect(page).toHaveURL(/\/login$/);
  });

  for (const [label, portal, home] of [
    ["Super Admin", "super-admin", /\/super-admin$/],
    ["Admin (Order Manager)", "admin", /\/admin$/],
  ] as const) {
    test(`staff demo login: ${label}`, async ({ page }) => {
      await page.goto(`/${portal}/login`);
      await expect(page.getByText(/Forgot your password/)).toHaveCount(0);
      await page.locator("li", { hasText: label }).getByRole("button", { name: "Use this login" }).click();
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForURL(home);
      await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    });
  }
});
