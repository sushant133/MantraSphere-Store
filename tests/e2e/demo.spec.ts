import { test, expect } from "@playwright/test";

// Runs only when the demo website is enabled (DEMO_MODE=true).
test.skip(process.env.DEMO_MODE !== "true", "demo mode off");

test.describe("demo website logins", () => {
  test("customer login page shows demo login, has no password reset, and it works", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Forgot password?")).toHaveCount(0);
    await expect(page.getByText(process.env.DEMO_CUSTOMER_EMAIL!)).toBeVisible();
    await page.locator("li", { hasText: "Demo customer" }).getByRole("button", { name: "Use this login" }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/localhost:\d+\/$/);
    await page.goto("/account");
    await expect(page.getByText(process.env.DEMO_CUSTOMER_EMAIL!)).toBeVisible();
  });

  test("password reset pages are disabled", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/reset-password?token=abcdefghijklmnopqrstuvwxyz");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("staff demo login: Demo admin", async ({ page }) => {
    await page.goto("/login");
    await page.locator("li", { hasText: "Demo admin" }).getByRole("button", { name: "Use this login" }).click();
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("the Super Admin login is never published, but still works", async ({ page }) => {
    const id = process.env.SEED_SUPER_ADMIN_EMAIL!;
    const pw = process.env.SEED_SUPER_ADMIN_PASSWORD!;
    for (const path of ["/login", "/super-admin/login"]) {
      await page.goto(path);
      await expect(page.getByText("Demo customer")).toBeVisible();
      const html = (await (await page.request.get(page.url())).text()) + (await page.content());
      for (const secret of [id, pw, "Super Admin"]) expect(html.includes(secret)).toBe(false);
    }
    await page.locator('[name="identifier"]').fill(id);
    await page.locator('[name="password"]').fill(pw);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/super-admin$/);
  });
});
