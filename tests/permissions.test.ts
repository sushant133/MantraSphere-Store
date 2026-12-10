import { describe, it, expect } from "vitest";
import { hasPermission, sanitizePermissions, escalations, effectivePermissions, ALL_PERMISSIONS } from "../src/lib/permissions";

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

  it("detects privilege escalation by non super admins", () => {
    const actor = { isSuperAdmin: false, permissions: new Set(["products:view"]) };
    expect(escalations(actor, ["products:view", "admins:create"])).toEqual(["admins:create"]);
    expect(escalations({ isSuperAdmin: true, permissions: [] }, ALL_PERMISSIONS)).toEqual([]);
  });
});
