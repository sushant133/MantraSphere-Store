import { describe, it, expect } from "vitest";
import { customerDestination, isStaffPath, staffDestination } from "../src/lib/auth/redirects";

const sa = { isSuperAdmin: true, permissions: [] };
const admin = (...permissions: string[]) => ({ isSuperAdmin: false, permissions });

describe("sign-in destinations", () => {
  it("returns customers to the store page they came from", () => {
    expect(customerDestination("/products/tv#reviews")).toBe("/products/tv#reviews");
    expect(customerDestination("/checkout?x=1")).toBe("/checkout?x=1");
    expect(customerDestination()).toBe("/");
    expect(customerDestination("", "/account")).toBe("/account");
  });

  it("never leaves the site, enters a dashboard or loops for customers", () => {
    for (const next of ["//evil.test", "/\\evil.test", "/\t/evil.test", "/.//evil.test", "https://evil.test", "javascript:alert(1)", "/admin", "/admin/orders", "/x/../admin", "/super-admin?x", "/login?next=/cart", ["/cart"], null])
      expect(customerDestination(next), String(next)).toBe("/");
    expect(customerDestination("/administer")).toBe("/administer");
  });

  it("sends staff to their own portal", () => {
    expect(staffDestination(sa)).toBe("/super-admin");
    expect(staffDestination(sa, "/admin/orders?page=2")).toBe("/super-admin/orders?page=2");
    expect(staffDestination(admin("dashboard:view"), "/super-admin/orders")).toBe("/admin/orders");
    for (const next of ["/checkout", "//evil.test", "/admin/login", "/admin/", "/admin//evil.test/.."]) expect(staffDestination(sa, next), next).toMatch(/^\/super-admin/);
  });

  it("lands admins on the first module they can view", () => {
    expect(staffDestination(admin("dashboard:view", "orders:view"))).toBe("/admin");
    expect(staffDestination(admin("orders:view", "reviews:view"))).toBe("/admin/orders");
    expect(staffDestination(admin())).toBe("/admin");
  });

  it("recognises dashboard paths", () => {
    expect(isStaffPath("/admin?x=1")).toBe(true);
    expect(isStaffPath("/administer")).toBe(false);
    expect(isStaffPath(undefined)).toBe(false);
  });
});
