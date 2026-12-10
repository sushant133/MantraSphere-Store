import { test, expect, type Page } from "@playwright/test";
import { setUpAdmin, setPermissions } from "./admin-account";

const run = Date.now().toString(36);
const admin = { name: "Marketing Admin", email: `marketing-${run}@example.test`, username: `marketing${run}`, password: `Market-${run}-pw1` };

/** Permission switch → the dashboard page it opens. Menu names match, except for banners. */
const FEATURES = {
  "Festival Offers": "/promotions?kind=festival",
  "Special Sales": "/promotions?kind=special",
  "Discount Campaigns": "/promotions?kind=discount_campaign",
  "Flash Sales": "/flash-sales",
  Coupons: "/coupons",
  Banners: "/banners",
  "Promotion Analytics": "/promotions/analytics",
};

async function signIn(page: Page, id: string, password: string) {
  await page.goto("/login");
  await page.locator('[name="identifier"]').fill(id);
  await page.locator('[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(super-)?admin(\/|$)/);
}

const nepal = (ms: number) => new Date(Date.now() + ms + (5 * 60 + 45) * 60_000).toISOString().slice(0, 16);

async function fillCampaign(page: Page, name: string) {
  await page.locator('[name="name"]').fill(name);
  await page.locator('[name="startsAt"]').fill(nepal(86400_000));
  await page.locator('[name="endsAt"]').fill(nepal(7 * 86400_000));
  await page.locator('[name="discountValue"]').fill("5");
}

test.describe.serial("marketing permissions", () => {
  let sa: Page;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    sa = await (await browser.newContext()).newPage();
    await signIn(sa, process.env.SEED_SUPER_ADMIN_EMAIL!, process.env.SEED_SUPER_ADMIN_PASSWORD!);
    await setUpAdmin(sa, admin, { Orders: [] });
    page = await (await browser.newContext()).newPage();
    await signIn(page, admin.username, admin.password);
  });

  test("each feature opens on its own and nothing else", async () => {
    test.setTimeout(180_000);
    const nav = page.locator("aside nav");
    for (const granted of Object.keys(FEATURES)) {
      await setPermissions(sa, { [granted]: [] });
      for (const [feature, path] of Object.entries(FEATURES)) {
        await page.goto("/admin" + path);
        if (feature === granted) await expect(page, `${granted}: ${path}`).not.toHaveURL(/forbidden/);
        else await expect(page, `${granted}: ${path}`).toHaveURL(/\/admin\/forbidden$/);
        await expect(nav.locator(`a[href="/admin${path}"]`)).toHaveCount(feature === granted ? 1 : 0);
      }
      // Seeing a feature does not allow adding to it.
      await page.goto("/admin/promotions/new");
      await expect(page).toHaveURL(/\/admin\/forbidden$/);
    }
  });

  test("creating one kind of offer does not reach the others", async () => {
    await sa.goto("/super-admin/promotions/new?kind=discount_campaign");
    await fillCampaign(sa, `Discount ${run}`);
    await sa.getByRole("button", { name: "Use URL" }).nth(1).click();
    await sa.getByPlaceholder(/res\.cloudinary\.com/).fill("/hero/home-desktop.webp");
    await sa.getByRole("button", { name: "Save draft" }).click();
    await sa.waitForURL(/\/promotions\/[a-f0-9]{24}$/);
    const discountPath = new URL(sa.url()).pathname.replace("/super-admin", "/admin");

    await setPermissions(sa, { "Festival Offers": ["Add new", "Edit"] });
    await page.goto("/admin/promotions");
    await expect(page.getByText(`Discount ${run}`)).toHaveCount(0);
    await page.goto(discountPath);
    await expect(page).toHaveURL(/\/admin\/forbidden$/);
    await page.goto("/admin/promotions/new?kind=special");
    await expect(page).toHaveURL(/\/admin\/forbidden$/);

    await page.goto("/admin/promotions/new");
    await expect(page.locator('select[name="kind"] option')).toHaveText(["Festival offer"]);
    await expect(page.locator('[name="desktopBanner"]')).toHaveCount(0);

    // A tampered form is refused by the server.
    await fillCampaign(page, `Festival ${run}`);
    await page.locator('select[name="kind"] option').evaluate((o: HTMLOptionElement) => (o.value = "discount_campaign"));
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("You do not have permission to create discount campaigns.")).toBeVisible();

    await page.goto("/admin/promotions/new");
    await fillCampaign(page, `Festival ${run}`);
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.waitForURL(/\/promotions\/[a-f0-9]{24}$/);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

    // Pointing the edit form at another kind's campaign is refused too.
    await page.locator('input[name="id"]').evaluate((i: HTMLInputElement, id) => (i.value = id), discountPath.split("/").pop()!);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("You do not have permission to edit discount campaigns.")).toBeVisible();
  });

  test("editing an offer without the Banners permission keeps its pictures", async () => {
    await setPermissions(sa, { "Discount Campaigns": ["Edit"] });
    await page.goto("/admin/promotions");
    await page.getByRole("link", { name: `Discount ${run}` }).click();
    await page.locator('[name="discountValue"]').fill("6");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Saved as draft")).toBeVisible();
    await sa.goto(page.url().replace("/admin/", "/super-admin/"));
    await expect(sa.locator('[name="discountValue"]')).toHaveValue("6");
    await expect(sa.locator('[name="desktopBanner"]')).toHaveValue("/hero/home-desktop.webp");
  });

  test("Allow all gives full control of one feature", async () => {
    await setPermissions(sa, { Coupons: [] });
    await sa.getByRole("button", { name: "Allow all in Coupons" }).click();
    await sa.getByRole("button", { name: "Save permissions" }).click();
    await expect(sa.getByText("The Admin can open 1 of")).toBeVisible();
    await page.goto("/admin/coupons?edit=new");
    await expect(page.locator('[name="code"]')).toBeVisible();
    await page.goto("/admin/banners");
    await expect(page).toHaveURL(/\/admin\/forbidden$/);
  });
});
