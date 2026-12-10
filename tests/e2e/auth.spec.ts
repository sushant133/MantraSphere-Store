import { test, expect, type Page } from "@playwright/test";

// One sign-in page for every role. Creates accounts: needs a disposable, seeded database.
const run = Date.now().toString(36);
const SA = { id: process.env.SEED_SUPER_ADMIN_EMAIL!, pw: process.env.SEED_SUPER_ADMIN_PASSWORD! };
const customer = { email: `auth-${run}@example.test`, pw: `Customer-${run}-1` };
const admin = { email: `auth-admin-${run}@example.test`, username: `auth${run}`, pw: `Admin-${run}-pw1` };

async function signIn(page: Page, id: string, pw: string) {
  await page.locator('[name="identifier"]').fill(id);
  await page.locator('[name="password"]').fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe.serial("unified sign-in", () => {
  test("Super Admin: dashboard, requested page, old link and sign-out", async ({ page }) => {
    await page.goto("/super-admin/orders?page=1");
    await expect(page).toHaveURL(/\/login\?next=/);
    await signIn(page, SA.id, SA.pw);
    await page.waitForURL(/\/super-admin\/orders\?page=1$/);
    for (const path of ["/login", "/super-admin/login", "/admin/login"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/super-admin$/);
    }

    // An admin who can view orders but not the dashboard.
    await page.goto("/super-admin/admins/new");
    await page.locator('[name="name"]').fill("Auth Admin");
    await page.locator('[name="email"]').fill(admin.email);
    await page.locator('[name="username"]').fill(admin.username);
    await page.locator('[name="password"]').fill(admin.pw);
    await page.getByRole("button", { name: "View Orders", exact: true }).click();
    await page.getByRole("button", { name: "Create admin", exact: true }).click();
    await page.waitForURL(/\/admins\/[a-f0-9]{24}$/);

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(/\/login$/);
    await signIn(page, SA.id, SA.pw);
    await page.waitForURL(/\/super-admin$/);
  });

  test("admin: username or email, lands on a permitted module in the admin portal", async ({ browser }) => {
    for (const [id, from] of [[admin.username, "/login"], [admin.email.toUpperCase(), "/super-admin/login"]]) {
      const page = await (await browser.newContext()).newPage();
      await page.goto(from);
      await signIn(page, id, admin.pw);
      await page.waitForURL(/\/admin\/orders$/);
      await page.goto("/admin/products");
      await expect(page).toHaveURL(/\/admin\/forbidden$/);
      await page.context().close();
    }
  });

  test("customer: account, return to the requested page, never a dashboard", async ({ page, browser }) => {
    await page.goto("/register");
    await page.locator('[name="name"]').fill("Auth Customer");
    await page.locator('[name="email"]').fill(customer.email);
    await page.locator('[name="phone"]').fill("9800000001");
    await page.locator('[name="password"]').fill(customer.pw);
    await page.locator('[name="confirmPassword"]').fill(customer.pw);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/account");

    for (const [from, to] of [["/login", /\/account$/], ["/account/wishlist", /\/account\/wishlist$/], ["/admin/orders", /\/account$/], ["/login?next=//example.com", /localhost:\d+\/account$/]] as const) {
      const p = await (await browser.newContext()).newPage();
      await p.goto(from);
      await signIn(p, customer.email, customer.pw);
      await p.waitForURL(to);
      expect((await p.context().cookies()).map((c) => c.name)).not.toContain("ms_staff");
      await p.context().close();
    }
  });

  test("wrong passwords look the same for every account and lock only after 5 failures", async ({ page }) => {
    await page.goto("/login");
    const alert = page.locator("form").getByRole("alert");
    for (const id of [customer.email, admin.username, "nobody@example.test"]) {
      await signIn(page, id, "wrong-password");
      await expect(alert).toHaveText("Incorrect email, username or password.");
      await expect(page.locator('[name="identifier"]')).toHaveValue(id);
      await page.reload();
    }
    for (let i = 0; i < 4; i++) {
      await signIn(page, "nobody@example.test", "wrong-password");
      await expect(alert).toHaveText("Incorrect email, username or password.");
      await page.reload();
    }
    await signIn(page, "nobody@example.test", "wrong-password");
    await expect(alert).toContainText("Too many attempts");
  });
});
