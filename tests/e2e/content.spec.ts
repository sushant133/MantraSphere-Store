import { test, expect, type BrowserContext, type Page } from "@playwright/test";

// Writes banners, settings and inquiries, and expects no live offers: needs a freshly seeded, disposable database.
// Named to run before flows.spec.ts, which publishes a festival offer.
const run = Date.now().toString(36);
const BASE = "/super-admin";
const admin = { email: `content-${run}@example.test`, username: `content${run}`, password: `Content-${run}-pw1` };

async function login(page: Page, portal: string, id: string, pw: string) {
  await page.goto(`${portal}/login`);
  await page.locator('[name="identifier"]').fill(id);
  await page.locator('[name="password"]').fill(pw);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(new RegExp(`${portal}$`));
}

// Staff sign-in is rate limited, so the session is created once and reused.
let session: Awaited<ReturnType<BrowserContext["cookies"]>> = [];
async function superLogin(page: Page) {
  if (session.length) return page.context().addCookies(session);
  await login(page, BASE, process.env.SEED_SUPER_ADMIN_EMAIL!, process.env.SEED_SUPER_ADMIN_PASSWORD!);
  session = await page.context().cookies();
}

const hero = (page: Page) => page.getByRole("region", { name: "Offers and promotions" });

async function saveContact(page: Page, values: Record<string, string>) {
  await page.goto(`${BASE}/support/settings`);
  for (const [k, v] of Object.entries(values)) await page.locator(`[name="${k}"]`).fill(v);
  await page.getByRole("button", { name: /^Save contact/ }).click();
}

async function addBanner(page: Page, values: Record<string, string>, position = "hero") {
  await page.goto(`${BASE}/banners?edit=new&position=${position}`);
  for (const [k, v] of Object.entries(values)) await page.locator(`main [name="${k}"]`).fill(v);
  await page.locator('main [name="isPublished"]').check();
  await page.getByRole("button", { name: "Save banner" }).click();
  await expect(page.getByText("Banner saved")).toBeVisible();
}

test.describe.serial("hero, navigation, footer and contact", () => {
  test("default banners: arrows, dots and autoplay interval", async ({ page }) => {
    await page.goto("/");
    const slide = (n: number) => hero(page).getByRole("group", { name: `${n} of 3` });
    await expect(slide(1)).not.toHaveAttribute("inert");
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(slide(2)).not.toHaveAttribute("inert");
    await page.getByRole("button", { name: "Previous slide" }).click();
    await page.getByRole("button", { name: "Go to slide 3" }).click();
    await expect(slide(3)).not.toHaveAttribute("inert");

    await superLogin(page);
    await page.goto(`${BASE}/banners`);
    await page.locator('[name="hero.intervalSeconds"]').fill("2");
    await page.getByRole("button", { name: /^Save hero/ }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();
    await page.goto("/");
    await page.mouse.move(5, 5);
    await expect(slide(2)).not.toHaveAttribute("inert", { timeout: 5000 });
  });

  test("promotions: schedule, order, link, enable/disable and mode", async ({ page }) => {
    await superLogin(page);
    await addBanner(page, { heading: `Sale A ${run}`, link: "/offers" });
    await addBanner(page, { heading: `Sale B ${run}`, link: "/flash-sale", description: "Extra details" });
    await addBanner(page, { heading: `Future ${run}`, startsAt: "2099-01-01T10:00" });
    await addBanner(page, { heading: `Past ${run}`, startsAt: "2020-01-01T10:00", endsAt: "2020-01-02T10:00" });

    await page.goto("/");
    const headings = hero(page).locator("h2");
    await expect(headings).toHaveText([`Sale B ${run}`, `Sale A ${run}`]);

    await page.goto(`${BASE}/banners`);
    await page.getByRole("button", { name: `Move Sale A ${run} up` }).click();
    await expect(page.getByText("Order updated")).toBeVisible();
    await page.goto("/");
    await expect(headings).toHaveText([`Sale A ${run}`, `Sale B ${run}`]);
    // The artwork itself is clickable, not only a button.
    await hero(page).click({ position: { x: 700, y: 60 } });
    await page.waitForURL("**/offers");

    const setMode = async (mode: string) => {
      await page.goto(`${BASE}/banners`);
      await page.locator('[name="hero.mode"]').selectOption(mode);
      await page.getByRole("button", { name: /^Save hero/ }).click();
      await expect(page.getByText("Settings saved")).toBeVisible();
      await page.goto("/");
    };
    await setMode("default");
    await expect(headings).toHaveCount(3);
    await setMode("both");
    await expect(headings).toHaveCount(5);
    await setMode("auto");
    await expect(headings).toHaveCount(2);

    for (const n of ["A", "B"]) {
      await page.goto(`${BASE}/banners`);
      await page.getByRole("row", { name: new RegExp(`Sale ${n} ${run}`) }).getByRole("button", { name: "Disable" }).click();
      await expect(page.getByText("Banner disabled")).toBeVisible();
    }
    await page.goto("/");
    await expect(headings.first()).toHaveText("Everything your home needs");
  });

  test("banner fields can be cleared, and a rejected form keeps its input", async ({ page }) => {
    await superLogin(page);
    await page.goto(`${BASE}/banners`);
    await page.getByRole("row", { name: new RegExp(`Sale B ${run}`) }).getByRole("link", { name: "Edit" }).click();
    const form = page.locator("form", { has: page.getByRole("button", { name: "Save banner" }) });
    await form.locator('[name="link"]').fill("//evil.test");
    await form.locator('[name="description"]').fill("");
    await form.getByRole("button", { name: "Save banner" }).click();
    await expect(form.getByText("Use a relative path")).toBeVisible();
    await expect(form.locator('[name="link"]')).toHaveValue("//evil.test");
    await form.locator('[name="link"]').fill("");
    await form.getByRole("button", { name: "Save banner" }).click();
    await expect(page.getByText("Banner saved")).toBeVisible();
    await page.goto(`${BASE}/banners`);
    await expect(page.getByRole("row", { name: new RegExp(`Sale B ${run}`) })).toContainText("No destination");
  });

  test("default banners can be customised", async ({ page }) => {
    await superLogin(page);
    await page.goto(`${BASE}/banners`);
    await page.getByRole("button", { name: "Customise default banners" }).click();
    await expect(page.getByText("Default banners are ready to edit")).toBeVisible();
    await page.getByRole("row", { name: /Upgrade your kitchen/ }).getByRole("button", { name: "Disable" }).click();
    await expect(page.getByText("Banner disabled")).toBeVisible();
    await page.goto("/");
    await expect(hero(page).locator("h2")).toHaveText(["Everything your home needs", "Electronics for every room"]);
  });

  test("header tooltips and every Help & Support destination", async ({ page }) => {
    await page.goto("/");
    const tip = page.locator('[data-slot="tooltip-content"]');
    for (const [role, name, label] of [
      ["link", /^Wishlist/, "Wishlist"],
      ["link", /^Shopping Cart/, "Shopping Cart"],
      ["link", /^Notifications/, "Notifications"],
      ["link", /^My Account/, "My Account"],
    ] as const) {
      await page.locator("header").getByRole(role, { name }).hover();
      await expect(tip.filter({ hasText: label })).toBeVisible();
    }
    await page.mouse.move(640, 600);
    await expect(tip).toHaveCount(0);

    // A visible text link in the upper bar, above the logo row.
    const help = page.locator("header").getByRole("button", { name: "Help & Support" });
    await expect(help).toHaveText("Help & Support");
    expect((await help.boundingBox())!.y).toBeLessThan((await page.locator("header").getByRole("link", { name: /home$/ }).boundingBox())!.y);

    for (const [label, path, heading] of [
      ["Contact Us", "/pages/contact-us", "Contact Us"],
      ["FAQs", "/pages/faq", "Frequently Asked Questions"],
      ["Shipping Information", "/pages/shipping-information", "Shipping Information"],
      ["Returns & Refunds", "/pages/return-refund-policy", "Return & Refund Policy"],
      ["Order Tracking", "/track-order", "Track your order"],
      ["Customer Support", "/pages/contact-us#support", "Contact Us"],
    ]) {
      await page.locator("header").getByRole("button", { name: "Help & Support" }).click();
      await page.getByRole("menuitem", { name: label }).click();
      await page.waitForURL(`**${path}`);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    }
  });

  test("contact details and social links are configurable and removable", async ({ page }) => {
    await superLogin(page);
    await saveContact(page, { "social.facebook": "https://not-facebook.test/x" });
    await expect(page.getByText("Enter a full Facebook link")).toBeVisible();

    await saveContact(page, { "social.facebook": "https://facebook.com/example", "social.linkedin": "https://www.linkedin.com/company/example", "contact.phone": "01-5550100", "contact.whatsapp": "9800000000", "contact.mapEmbed": '<iframe src="https://www.google.com/maps/embed?pb=test" width="600"></iframe>' });
    await expect(page.getByText("Settings saved")).toBeVisible();
    await page.goto("/pages/contact-us");
    const footer = page.locator("footer");
    await expect(footer.getByRole("link", { name: /Facebook/ })).toHaveAttribute("href", "https://facebook.com/example");
    await expect(footer.getByRole("link", { name: /LinkedIn/ })).toBeVisible();
    await expect(footer.getByRole("link", { name: /TikTok/ })).toHaveCount(0);
    await expect(page.locator("main").getByRole("link", { name: /Call us/ })).toHaveAttribute("href", "tel:015550100");
    await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", "https://wa.me/9779800000000");
    await expect(page.locator("iframe")).toHaveAttribute("src", "https://www.google.com/maps/embed?pb=test");

    await saveContact(page, { "social.facebook": "", "social.linkedin": "", "contact.phone": "", "contact.whatsapp": "", "contact.mapEmbed": "" });
    await expect(page.getByText("Settings saved")).toBeVisible();
    await page.goto("/pages/contact-us");
    await expect(footer.getByText("Follow Us")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Call us|WhatsApp/ })).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("contact form validates, keeps input and reaches the inbox", async ({ page }) => {
    await page.goto("/pages/contact-us");
    const f = (n: string) => page.locator(`main [name="${n}"]`);
    await f("name").fill("Test Person");
    await f("email").fill("person@example.test");
    await f("phone").fill("123");
    await f("category").selectOption("order");
    await f("subject").fill(`Inquiry ${run}`);
    await f("message").fill("Where is my order, please?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Enter a valid Nepali phone number")).toBeVisible();
    await expect(f("message")).toHaveValue("Where is my order, please?");
    await expect(f("category")).toHaveValue("order");
    await f("phone").fill("9812345678");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("we have your message")).toBeVisible();

    await superLogin(page);
    await page.goto(`${BASE}/support`);
    const row = page.getByRole("row", { name: new RegExp(`Inquiry ${run}`) });
    await row.getByRole("button", { name: "Resolve" }).click();
    await expect(row.getByText("resolved")).toBeVisible();
  });

  test("admins only manage what they were granted", async ({ page, browser }) => {
    await superLogin(page);
    await page.goto(`${BASE}/admins/new`);
    await page.locator('[name="name"]').fill("Content Admin");
    await page.locator('[name="email"]').fill(admin.email);
    await page.locator('[name="username"]').fill(admin.username);
    await page.locator('[name="password"]').fill(admin.password);
    for (const p of ["View Dashboard", "View Banners", "View Customer Support & Contact Info", "Manage Settings Customer Support & Contact Info"]) await page.getByRole("button", { name: p, exact: true }).click();
    await page.getByRole("button", { name: "Create admin", exact: true }).click();
    await page.waitForURL(/\/admins\/[a-f0-9]{24}$/);

    const ctx = await browser.newContext();
    const a = await ctx.newPage();
    await login(a, "/admin", admin.username, admin.password);
    await a.goto("/admin/banners");
    await expect(a.getByRole("heading", { name: "Hero & Promo Banners" })).toBeVisible();
    await expect(a.locator('[name="hero.mode"]')).toHaveCount(0);
    await expect(a.getByRole("button", { name: /Disable|Enable|Delete/ })).toHaveCount(0);
    await a.goto("/admin/support/settings");
    await a.locator('[name="contact.responseTime"]').fill("Within 2 hours");
    await a.getByRole("button", { name: /^Save contact/ }).click();
    await expect(a.getByText("Settings saved")).toBeVisible();
    await a.goto("/admin/support");
    await expect(a.getByRole("button", { name: /Resolve|Reopen|Delete/ })).toHaveCount(0);
    await a.goto("/admin/settings");
    await a.waitForURL("**/forbidden");
    await ctx.close();
  });

  test("no horizontal overflow on phones and tablets", async ({ page }) => {
    for (const width of [320, 375, 768, 1024]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of ["/", "/pages/contact-us", "/pages/shipping-information", "/login", "/register"]) {
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}px`).toBeLessThanOrEqual(0);
      }
    }
  });
});
