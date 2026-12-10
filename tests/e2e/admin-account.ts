import { expect, type Page } from "@playwright/test";

export type AdminLogin = { name: string; email: string; username: string; password: string };

/**
 * Sets up the store's single Admin account (creating it if needed) with exactly these permissions.
 * `page` must be signed in as the Super Admin. Example: { Orders: ["Edit"], Banners: [] }
 */
export async function setUpAdmin(page: Page, admin: AdminLogin, access: Record<string, string[]>) {
  await page.goto("/super-admin/admins");
  const create = page.getByRole("button", { name: "Create admin" });
  const isNew = await create.isVisible();
  for (const k of ["name", "email", "username", "password"] as const) await page.locator(`[name="${k}"]`).fill(admin[k]);
  await (isNew ? create : page.getByRole("button", { name: "Save account" })).click();
  await expect(page.getByText(isNew ? "Admin created" : "Admin account saved")).toBeVisible();
  await setPermissions(page, access);
}

export async function setPermissions(page: Page, access: Record<string, string[]>) {
  await page.goto("/super-admin/admins");
  await page.getByRole("button", { name: "Turn everything off" }).click();
  for (const [area, extras] of Object.entries(access)) {
    await page.getByRole("switch", { name: area, exact: true }).click();
    for (const e of extras) await page.getByRole("group", { name: `What the Admin can do in ${area}` }).getByLabel(e, { exact: true }).check();
  }
  await page.getByRole("button", { name: "Save permissions" }).click();
  await expect(page.getByText("Permissions saved")).toBeVisible();
}
