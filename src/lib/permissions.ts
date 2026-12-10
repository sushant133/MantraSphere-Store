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
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  approve: "Approve",
  reject: "Reject",
  publish: "Publish",
  unpublish: "Unpublish",
  export: "Export",
  import: "Import",
  manage_settings: "Manage Settings",
};

type ModuleDef = { key: string; label: string; group: string; actions: readonly Action[] };

const ALL: readonly Action[] = ACTIONS;
const CRUD: readonly Action[] = ["view", "create", "edit", "delete", "export"];

export const MODULES = [
  { key: "dashboard", label: "Dashboard", group: "Overview", actions: ["view"] },
  { key: "products", label: "Products", group: "Catalog", actions: ALL },
  { key: "categories", label: "Categories", group: "Catalog", actions: ["view", "create", "edit", "delete", "publish", "unpublish"] },
  { key: "brands", label: "Brands", group: "Catalog", actions: ["view", "create", "edit", "delete", "publish", "unpublish"] },
  { key: "inventory", label: "Inventory", group: "Catalog", actions: ["view", "create", "edit", "export", "import"] },
  { key: "suppliers", label: "Suppliers & Purchases", group: "Catalog", actions: CRUD },
  { key: "orders", label: "Orders", group: "Sales", actions: ["view", "edit", "approve", "reject", "delete", "export"] },
  { key: "returns", label: "Returns & Cancellations", group: "Sales", actions: ["view", "approve", "reject", "edit"] },
  { key: "payments", label: "Payments", group: "Sales", actions: ["view", "approve", "edit", "export", "manage_settings"] },
  { key: "invoices", label: "Invoices", group: "Sales", actions: ["view", "create", "export"] },
  { key: "customers", label: "Customers", group: "Customers", actions: ["view", "edit", "delete", "export"] },
  { key: "reviews", label: "Reviews", group: "Customers", actions: ["view", "approve", "reject", "delete"] },
  { key: "support", label: "Customer Support & Contact Info", group: "Customers", actions: ["view", "edit", "delete", "manage_settings"] },
  { key: "promotions", label: "Promotions & Festival Offers", group: "Marketing", actions: ALL },
  { key: "flash_sales", label: "Flash Sales", group: "Marketing", actions: ALL },
  { key: "coupons", label: "Coupons", group: "Marketing", actions: ["view", "create", "edit", "delete", "publish", "unpublish", "export"] },
  { key: "banners", label: "Banners", group: "Content", actions: ["view", "create", "edit", "delete", "publish", "unpublish", "manage_settings"] },
  { key: "cms", label: "CMS Pages & Homepage", group: "Content", actions: ["view", "create", "edit", "delete", "publish", "unpublish", "manage_settings"] },
  { key: "shipping", label: "Shipping & Delivery", group: "Operations", actions: ["view", "create", "edit", "delete", "manage_settings"] },
  { key: "reports", label: "Reports & Analytics", group: "Operations", actions: ["view", "export"] },
  { key: "notifications", label: "Notifications", group: "Operations", actions: ["view", "manage_settings"] },
  { key: "audit_logs", label: "Audit Logs", group: "Security", actions: ["view", "export"] },
  { key: "admins", label: "Admin Accounts", group: "Security", actions: ["view", "create", "edit", "delete"] },
  { key: "roles", label: "Roles & Permissions", group: "Security", actions: ["view", "create", "edit", "delete"] },
  { key: "settings", label: "Store Settings", group: "Security", actions: ["view", "manage_settings"] },
] as const satisfies readonly ModuleDef[];

export type ModuleKey = (typeof MODULES)[number]["key"];
export type Permission = `${ModuleKey}:${Action}`;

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

/** Effective permission set = role permissions ∪ individually granted permissions. */
export function effectivePermissions(rolePerms: readonly string[] = [], userPerms: readonly string[] = []): Set<string> {
  return new Set(sanitizePermissions([...rolePerms, ...userPerms]));
}

/**
 * Privilege-escalation guard: a non-super-admin may only grant permissions they
 * themselves hold. Returns the permissions that would be an escalation.
 */
export function escalations(actor: Principal, requested: readonly string[]): string[] {
  if (actor.isSuperAdmin) return [];
  const held = actor.permissions instanceof Set ? actor.permissions : new Set(actor.permissions);
  return requested.filter((p) => !held.has(p));
}
