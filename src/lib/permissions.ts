/**
 * Permission catalogue shared by server and client. Pure module: no server-only
 * imports so it can render the permission matrix in the browser, but every
 * authorization decision is made on the server (see lib/auth/guards.ts).
 */

export const ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "reject",
  "publish",
  "unpublish",
  "export",
  "import",
  "manage_settings",
] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  view: "View",
  create: "Add new",
  edit: "Edit",
  delete: "Delete",
  approve: "Approve",
  reject: "Reject",
  publish: "Publish",
  unpublish: "Unpublish",
  export: "Export",
  import: "Import from file",
  manage_settings: "Change settings",
};

type ModuleDef = { key: string; label: string; hint: string; group: string; actions: readonly Action[] };

const ALL: readonly Action[] = ACTIONS;
const CAMPAIGN: readonly Action[] = ["view", "create", "edit", "delete", "approve", "reject", "publish", "unpublish"];
const CRUD: readonly Action[] = ["view", "create", "edit", "delete", "export"];

/**
 * Areas the Super Admin can open to the Admin. The Admin account and its permissions are deliberately not
 * listed: only the Super Admin can manage them.
 */
export const MODULES = [
  { key: "dashboard", label: "Dashboard", hint: "Sales figures and charts on the dashboard home", group: "Overview", actions: ["view"] },
  { key: "products", label: "Products", hint: "Product list, prices and photos", group: "Catalog", actions: ALL },
  { key: "categories", label: "Categories", hint: "Product categories and menus", group: "Catalog", actions: ["view", "create", "edit", "delete", "publish", "unpublish"] },
  { key: "brands", label: "Brands", hint: "Brand names and logos", group: "Catalog", actions: ["view", "create", "edit", "delete", "publish", "unpublish"] },
  { key: "inventory", label: "Inventory", hint: "Stock levels and adjustments", group: "Catalog", actions: ["view", "create", "edit", "export", "import"] },
  { key: "suppliers", label: "Suppliers & Purchases", hint: "Suppliers and purchase records", group: "Catalog", actions: CRUD },
  { key: "orders", label: "Orders", hint: "Customer orders and their status", group: "Sales", actions: ["view", "edit", "approve", "reject", "delete", "export"] },
  { key: "returns", label: "Returns & Cancellations", hint: "Return, refund and cancellation requests", group: "Sales", actions: ["view", "approve", "reject", "edit"] },
  { key: "payments", label: "Payments", hint: "Payment records and confirmations", group: "Sales", actions: ["view", "approve", "edit", "export", "manage_settings"] },
  { key: "invoices", label: "Invoices", hint: "Invoices for orders", group: "Sales", actions: ["view", "create", "export"] },
  { key: "customers", label: "Customers", hint: "Customer accounts and contact details", group: "Customers", actions: ["view", "edit", "delete", "export"] },
  { key: "reviews", label: "Reviews", hint: "Product reviews from customers", group: "Customers", actions: ["view", "approve", "reject", "delete"] },
  { key: "support", label: "Customer Support & Contact Info", hint: "Contact form messages, phone, email and social links", group: "Customers", actions: ["view", "edit", "delete", "manage_settings"] },
  { key: "festival_offers", label: "Festival Offers", hint: "Dashain, Tihar and other festival offers", group: "Marketing & Promotions", actions: CAMPAIGN },
  { key: "special_sales", label: "Special Sales", hint: "Promotional campaigns such as clearance or weekend sales", group: "Marketing & Promotions", actions: CAMPAIGN },
  { key: "discount_campaigns", label: "Discount Campaigns", hint: "Discounts on products, categories, brands or the whole cart", group: "Marketing & Promotions", actions: CAMPAIGN },
  { key: "flash_sales", label: "Flash Sales", hint: "Short sales with limited stock", group: "Marketing & Promotions", actions: CAMPAIGN },
  { key: "coupons", label: "Coupons", hint: "Discount codes customers enter at checkout", group: "Marketing & Promotions", actions: ["view", "create", "edit", "delete", "publish", "unpublish"] },
  { key: "banners", label: "Banners", hint: "Homepage slider, promotional banners and the pictures on offers", group: "Marketing & Promotions", actions: ["view", "create", "edit", "delete", "publish", "unpublish", "manage_settings"] },
  { key: "promotion_analytics", label: "Promotion Analytics", hint: "Sales and discounts from offers and coupons", group: "Marketing & Promotions", actions: ["view"] },
  { key: "cms", label: "CMS Pages & Homepage", hint: "About, FAQ and policy pages, and homepage sections", group: "Content", actions: ["view", "create", "edit", "delete", "publish", "unpublish", "manage_settings"] },
  { key: "shipping", label: "Shipping & Delivery", hint: "Delivery areas, fees and couriers", group: "Operations", actions: ["view", "create", "edit", "delete", "manage_settings"] },
  { key: "reports", label: "Reports & Analytics", hint: "Sales and stock reports", group: "Operations", actions: ["view", "export"] },
  { key: "notifications", label: "Notifications", hint: "Alerts about orders, stock and customers", group: "Operations", actions: ["view", "manage_settings"] },
  { key: "audit_logs", label: "Audit Logs", hint: "History of who changed what", group: "System", actions: ["view", "export"] },
  { key: "settings", label: "Store Settings", hint: "Store name, taxes, payments and other store-wide options", group: "System", actions: ["view", "manage_settings"] },
] as const satisfies readonly ModuleDef[];

export type ModuleKey = (typeof MODULES)[number]["key"];
export type Permission = `${ModuleKey}:${Action}`;

/** Promotions share one collection and one set of pages, but each kind has its own permissions. */
export const PROMOTION_KINDS = ["festival", "special", "discount_campaign"] as const;
export type PromotionKind = (typeof PROMOTION_KINDS)[number];
export const PROMOTION_MODULE = { festival: "festival_offers", special: "special_sales", discount_campaign: "discount_campaigns" } as const satisfies Record<PromotionKind, ModuleKey>;
export const PROMOTION_MODULES: readonly ModuleKey[] = Object.values(PROMOTION_MODULE);

export const MODULE_KEYS = MODULES.map((m) => m.key) as ModuleKey[];

export function perm(module: ModuleKey, action: Action): Permission {
  return `${module}:${action}`;
}

/** Every valid permission string. Used to sanitize anything submitted by a client. */
export const ALL_PERMISSIONS: Permission[] = MODULES.flatMap((m) =>
  (m.actions as readonly Action[]).map((a) => `${m.key}:${a}` as Permission),
);

const VALID = new Set<string>(ALL_PERMISSIONS);

export function sanitizePermissions(input: unknown): Permission[] {
  if (!Array.isArray(input)) return [];
  return Array.from(new Set(input.filter((p): p is Permission => typeof p === "string" && VALID.has(p))));
}

export type Principal = {
  isSuperAdmin: boolean;
  permissions: ReadonlySet<string> | readonly string[];
};

export function hasPermission(principal: Principal | null | undefined, module: ModuleKey, action: Action): boolean {
  if (!principal) return false;
  if (principal.isSuperAdmin) return true;
  const key = `${module}:${action}`;
  const p = principal.permissions;
  return p instanceof Set ? p.has(key) : (p as readonly string[]).includes(key);
}

/** The promotion kinds someone may perform `action` on. */
export function promotionKinds(principal: Principal, action: Action): PromotionKind[] {
  return PROMOTION_KINDS.filter((k) => hasPermission(principal, PROMOTION_MODULE[k], action));
}

/** Before each kind had its own permissions, `promotions:*` covered all of them and the analytics page. */
function expandOldPromotions(permissions: readonly string[]): string[] {
  return permissions.flatMap((p) => {
    const [module, action] = p.split(":");
    if (module !== "promotions") return [p];
    return [...PROMOTION_MODULES, "promotion_analytics"].map((m) => `${m}:${action}`);
  });
}

/**
 * What an admin may do: their own permissions, plus those of a role assigned before permissions were set
 * directly on the account. Saving the permissions page replaces the role with an explicit list.
 */
export function effectivePermissions(rolePerms: readonly string[] = [], userPerms: readonly string[] = []): Set<string> {
  return new Set(sanitizePermissions(expandOldPromotions([...rolePerms, ...userPerms])));
}

/** Nothing in an area works without seeing it, so permissions without "view" on the same area are dropped. */
export function requireView(permissions: readonly Permission[]): Permission[] {
  const set = new Set<string>(permissions);
  return permissions.filter((p) => set.has(`${p.split(":")[0]}:view`));
}
