import { test, expect, type Page } from "@playwright/test";
import { setUpAdmin, setPermissions } from "./admin-account";

// One sign-in page for every role. Creates accounts: needs a disposable, seeded database.
const run = Date.now().toString(36);
const SA = { id: process.env.SEED_SUPER_ADMIN_EMAIL!, pw: process.env.SEED_SUPER_ADMIN_PASSWORD! };
const customer = { email: `auth-${run}@example.test`, pw: `Customer-${run}-1` };
const admin = { name: "Auth Admin", email: `auth-admin-${run}@example.test`, username: `auth${run}`, password: `Admin-${run}-pw1` };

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
    await setUpAdmin(page, admin, { Orders: [] });

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(/\/login$/);
    await signIn(page, SA.id, SA.pw);
    await page.waitForURL(/\/super-admin$/);
  });

  test("admin: username or email, lands on a permitted module in the admin portal", async ({ browser }) => {
    for (const [id, from] of [[admin.username, "/login"], [admin.email.toUpperCase(), "/super-admin/login"]]) {
      const page = await (await browser.newContext()).newPage();
      await page.goto(from);
      await signIn(page, id, admin.password);
      await page.waitForURL(/\/admin\/orders$/);
      await page.goto("/admin/products");
      await expect(page).toHaveURL(/\/admin\/forbidden$/);
      await page.context().close();
    }
  });

  test("customer: homepage, return to the requested page, never a dashboard", async ({ page, browser }) => {
    await page.goto("/register");
    await page.locator('[name="name"]').fill("Auth Customer");
    await page.locator('[name="email"]').fill(customer.email);
    await page.locator('[name="phone"]').fill("9800000001");
    await page.locator('[name="password"]').fill(customer.pw);
    await page.locator('[name="confirmPassword"]').fill(customer.pw);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/account");

    for (const [from, to] of [["/login", /localhost:\d+\/$/], ["/account/wishlist", /\/account\/wishlist$/], ["/admin/orders", /localhost:\d+\/$/], ["/login?next=//example.com", /localhost:\d+\/$/]] as const) {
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

  test("Super Admin switches a permission on and off, and it applies to a signed-in admin at once", async ({ browser }) => {
    const sa = await (await browser.newContext()).newPage();
    await sa.goto("/login");
    await signIn(sa, SA.id, SA.pw);
    await sa.waitForURL(/\/super-admin$/);
    const page = await (await browser.newContext()).newPage();
    await page.goto("/login");
    await signIn(page, admin.username, admin.password);
    await page.waitForURL(/\/admin\/orders$/);
    const nav = page.locator("aside nav");

    await setPermissions(sa, { Orders: [], Brands: ["Add new"] });
    await page.goto("/admin/brands");
    await expect(page).toHaveURL(/\/admin\/brands$/);
    await expect(nav.getByRole("link", { name: "Brands" })).toBeVisible();

    await setPermissions(sa, { Orders: [] });
    await page.goto("/admin/brands");
    await expect(page).toHaveURL(/\/admin\/forbidden$/);
    await expect(nav.getByRole("link", { name: "Brands" })).toHaveCount(0);

    // Blocking signs the admin out straight away.
    await sa.getByRole("button", { name: "Block sign-in" }).click();
    await sa.getByRole("button", { name: "Block", exact: true }).click();
    await expect(sa.getByRole("button", { name: "Unblock sign-in" })).toBeVisible();
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/login/);
    await sa.getByRole("button", { name: "Unblock sign-in" }).click();
    await expect(sa.getByRole("button", { name: "Block sign-in" })).toBeVisible();
  });

  test("dashboards are closed to visitors, customers and admins without access", async ({ browser }) => {
    const areas = ["", "/products", "/orders", "/customers", "/payments", "/settings", "/admins", "/audit-logs", "/reports", "/banners", "/cms", "/shipping", "/coupons", "/inventory", "/support/settings"];
    const visitor = await browser.newContext();
    const shopper = await browser.newContext();
    const sp = await shopper.newPage();
    await sp.goto("/login");
    await signIn(sp, customer.email, customer.pw);
    await sp.waitForURL(/localhost:\d+\/$/);
    for (const ctx of [visitor, shopper]) {
      for (const base of ["/admin", "/super-admin"]) {
        for (const a of areas) {
          const r = await ctx.request.get(base + a, { maxRedirects: 0 });
          expect([r.status(), r.headers().location], base + a).toEqual([307, expect.stringContaining("/login?next=")]);
        }
      }
      // A made-up staff cookie gets past the first check but not the server.
      await ctx.addCookies([{ name: "ms_staff", value: "forged", url: new URL((await ctx.request.get("/login")).url()).origin }]);
      const p = await ctx.newPage();
      for (const path of ["/super-admin/settings", "/admin/orders"]) {
        await p.goto(path);
        await expect(p, path).toHaveURL(/\/login/);
      }
      expect((await ctx.request.get("/api/admin/export/customers")).status()).toBe(401);
    }

    const ap = await (await browser.newContext()).newPage();
    await ap.goto("/login");
    await signIn(ap, admin.username, admin.password);
    await ap.waitForURL(/\/admin\/orders$/);
    for (const a of areas.filter((x) => x && x !== "/orders")) {
      await ap.goto("/admin" + a);
      await expect(ap, a).toHaveURL(/\/admin\/forbidden$/);
      await ap.goto("/super-admin" + a);
      await expect(ap, "super " + a).toHaveURL(/\/admin$/);
    }
    // Staff are not customers either.
    await ap.goto("/account");
    await expect(ap).toHaveURL(/\/login\?next=/);
  });
});
