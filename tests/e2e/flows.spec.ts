import { test, expect, type Page } from "@playwright/test";

const SA_EMAIL = process.env.SEED_SUPER_ADMIN_EMAIL!;
const SA_PASSWORD = process.env.SEED_SUPER_ADMIN_PASSWORD!;
const run = Date.now().toString(36);
const customer = { name: "Test Customer", email: `customer-${run}@example.test`, phone: "9812345678", password: `Cust0mer-${run}` };
const admin = { name: "Order Clerk", email: `clerk-${run}@example.test`, username: `clerk${run}`, password: `Clerk-${run}-pw1` };
const promoName = `Dashain Test Offer ${run}`;

async function staffLogin(page: Page, portal: "admin" | "super-admin", id: string, pw: string) {
  await page.goto(`/${portal}/login`);
  await page.locator('[name="identifier"]').fill(id);
  await page.locator('[name="password"]').fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
  // This admin has no dashboard permission, so sign-in opens Orders instead.
  await page.waitForURL(portal === "admin" ? /\/admin\/orders$/ : /\/super-admin$/);
}

test.describe.serial("MantraSphere end-to-end", () => {
  test("customer registers, buys with COD, and stock is reserved", async ({ page }) => {
    await page.goto("/register");
    await page.locator('[name="name"]').fill(customer.name);
    await page.locator('[name="email"]').fill(customer.email);
    await page.locator('[name="phone"]').fill(customer.phone);
    await page.locator('[name="password"]').fill(customer.password);
    await page.locator('[name="confirmPassword"]').fill(customer.password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/account");
    await expect(page.getByText(customer.email)).toBeVisible();

    await page.goto("/products/panasonic-1-8l-electric-rice-cooker");
    await expect(page.getByRole("heading", { name: /Panasonic 1.8L/ })).toBeVisible();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByText("Added to cart").first()).toBeVisible();

    await page.goto("/cart");
    await expect(page.getByText("Shopping Cart (2)")).toBeVisible();
    await page.getByRole("link", { name: "Proceed to checkout" }).click();
    await page.waitForURL("**/checkout");

    await page.locator('select[name="province"]').selectOption("Bagmati Province");
    await expect(page.locator('select[name="district"] option', { hasText: "Lalitpur" })).toBeAttached();
    await page.locator('select[name="district"]').selectOption("Lalitpur");
    await page.locator('input[name="municipality"]').fill("Lalitpur Metropolitan City");
    await page.locator('input[name="ward"]').fill("3");
    await page.locator('input[name="street"]').fill("Pulchowk, House 12");
    // Kathmandu Valley zone: Rs. 100 delivery, free above Rs. 5,000 → 2 × 5,290 qualifies.
    const placeBtn = page.getByRole("button", { name: /Place order/ });
    await expect(placeBtn).toBeEnabled(); // disabled until the location-based quote has refreshed
    await expect(page.locator("aside").getByText("FREE")).toBeVisible();
    // Capture the quoted total (depends on whatever offers are live) and expect the order to match it exactly.
    const quoted = (await placeBtn.textContent())!.match(/Rs\. [\d,.]+/)![0];
    await placeBtn.click();
    await page.waitForURL("**/order/confirmation**");
    await expect(page.getByText("Thank you! Your order is placed.")).toBeVisible();
    await expect(page.getByText(quoted).first()).toBeVisible();

    await page.goto("/account/orders");
    await expect(page.getByText(/MS\d{8}/).first()).toBeVisible();
  });

  test("Super Admin creates a restricted admin", async ({ page }) => {
    await staffLogin(page, "super-admin", SA_EMAIL, SA_PASSWORD);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    await page.goto("/super-admin/admins/new");
    await page.locator('[name="name"]').fill(admin.name);
    await page.locator('[name="email"]').fill(admin.email);
    await page.locator('[name="username"]').fill(admin.username);
    await page.locator('[name="password"]').fill(admin.password);
    for (const p of ["View Orders", "Edit Orders", "View Promotions & Festival Offers", "Create Promotions & Festival Offers"]) {
      await page.getByRole("button", { name: p, exact: true }).click();
    }
    await page.getByRole("button", { name: "Create admin", exact: true }).click();
    await expect(page.getByText("Admin created")).toBeVisible();
    await page.waitForURL(/\/super-admin\/admins\/[a-f0-9]{24}$/);
  });

  test("restricted admin only sees and reaches permitted modules", async ({ page, request }) => {
    await staffLogin(page, "admin", admin.username, admin.password);
    const nav = page.locator("aside nav");
    await expect(nav.getByRole("link", { name: "Orders" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Products" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Admin Accounts" })).toHaveCount(0);

    // Direct URL access to unauthorized modules is blocked server-side.
    for (const path of ["/admin/products", "/admin/admins", "/admin/settings", "/admin/roles/new"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/forbidden$/);
    }
    // Admin cannot open the Super Admin console.
    await page.goto("/super-admin");
    await expect(page).toHaveURL(/\/admin$/);

    // Unauthorized API request is rejected with 403 (session cookie carried over).
    const cookies = await page.context().cookies();
    const res = await request.get("/api/admin/export/customers", { headers: { cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") } });
    expect(res.status()).toBe(403);

    // Permitted module works.
    await page.goto("/admin/orders");
    await expect(page.getByText(customer.name).first()).toBeVisible();
  });

  test("admin promotion requires approval before it is public", async ({ page, browser }) => {
    await staffLogin(page, "admin", admin.username, admin.password);
    await page.goto("/admin/promotions/new");
    await page.locator('[name="name"]').fill(promoName);
    const start = new Date(Date.now() - 60 * 60_000 + (5 * 60 + 45) * 60_000).toISOString().slice(0, 16);
    const end = new Date(Date.now() + 7 * 86400_000 + (5 * 60 + 45) * 60_000).toISOString().slice(0, 16);
    await page.locator('[name="startsAt"]').fill(start);
    await page.locator('[name="endsAt"]').fill(end);
    await page.locator('[name="discountValue"]').fill("10");
    await expect(page.getByText("Approval is required")).toBeVisible();
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByText(/Submitted for approval/)).toBeVisible();

    // Not public while pending.
    const pub = await browser.newPage();
    await pub.goto("/offers");
    await expect(pub.getByText(promoName)).toHaveCount(0);

    // Super Admin approves → it goes live.
    const sa = await browser.newPage();
    await staffLogin(sa, "super-admin", SA_EMAIL, SA_PASSWORD);
    await sa.goto("/super-admin/promotions?state=pending");
    const row = sa.getByRole("row", { name: new RegExp(promoName) });
    await row.getByRole("button", { name: "Approve" }).click();
    await expect(sa.getByText(/Approved and published/)).toBeVisible();

    await pub.goto("/offers");
    await expect(pub.getByText(promoName)).toBeVisible();
    // Discount is applied to listing prices: Rs. 5,290 rice cooker → Rs. 4,761.
    await pub.goto("/products/panasonic-1-8l-electric-rice-cooker");
    await expect(pub.getByText("Rs. 4,761").first()).toBeVisible();
  });
});
