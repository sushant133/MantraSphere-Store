import { describe, it, expect } from "vitest";
import { hasPermission, sanitizePermissions, requireView, effectivePermissions, promotionKinds } from "../src/lib/permissions";

describe("permissions", () => {
  it("super admin has every permission", () => {
    expect(hasPermission({ isSuperAdmin: true, permissions: [] }, "settings", "manage_settings")).toBe(true);
  });

  it("admins only have granted permissions", () => {
    const p = { isSuperAdmin: false, permissions: new Set(["products:view", "products:edit"]) };
    expect(hasPermission(p, "products", "edit")).toBe(true);
    expect(hasPermission(p, "products", "delete")).toBe(false);
    expect(hasPermission(p, "orders", "view")).toBe(false);
  });

  it("null principal has nothing", () => {
    expect(hasPermission(null, "dashboard", "view")).toBe(false);
  });

  it("drops unknown or malformed permissions", () => {
    expect(sanitizePermissions(["products:view", "products:fly", "root:*", 42, "dashboard:delete"])).toEqual(["products:view"]);
  });

  it("merges role and individual permissions", () => {
    const s = effectivePermissions(["products:view"], ["orders:view", "products:view"]);
    expect([...s].sort()).toEqual(["orders:view", "products:view"]);
  });

  it("never lets the admin account or its permissions be granted", () => {
    expect(sanitizePermissions(["admins:view", "admins:edit", "roles:edit"])).toEqual([]);
  });

  it("gives every marketing feature its own permissions", () => {
    const p = { isSuperAdmin: false, permissions: effectivePermissions([], ["festival_offers:view", "festival_offers:create", "special_sales:view"]) };
    expect(promotionKinds(p, "view")).toEqual(["festival", "special"]);
    expect(promotionKinds(p, "create")).toEqual(["festival"]);
    for (const m of ["discount_campaigns", "flash_sales", "coupons", "banners", "promotion_analytics"] as const) expect(hasPermission(p, m, "view"), m).toBe(false);
  });

  it("keeps access granted by the old shared promotions permission", () => {
    expect([...effectivePermissions(["promotions:view"], ["promotions:create", "promotions:import"])].sort()).toEqual([
      "discount_campaigns:create", "discount_campaigns:view", "festival_offers:create", "festival_offers:view", "promotion_analytics:view", "special_sales:create", "special_sales:view",
    ]);
  });

  it("drops actions on areas the admin cannot view", () => {
    expect(requireView(["orders:view", "orders:edit", "products:delete"])).toEqual(["orders:view", "orders:edit"]);
  });
});
