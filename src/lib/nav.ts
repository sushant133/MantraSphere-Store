import type { ModuleKey } from "./permissions";

export type NavItem = { href: string; label: string; icon: string; module: ModuleKey; superOnly?: boolean };
export type NavGroup = { title: string; items: NavItem[] };

/** Dashboard navigation. Items are shown only if the user can `view` the module (checked on the server). */
export const DASHBOARD_NAV: NavGroup[] = [
  { title: "Overview", items: [{ href: "", label: "Dashboard", icon: "LayoutDashboard", module: "dashboard" }] },
  {
    title: "Catalog",
    items: [
      { href: "/products", label: "Products", icon: "Package", module: "products" },
      { href: "/categories", label: "Categories", icon: "FolderTree", module: "categories" },
      { href: "/brands", label: "Brands", icon: "BadgeCheck", module: "brands" },
      { href: "/inventory", label: "Inventory", icon: "Warehouse", module: "inventory" },
      { href: "/suppliers", label: "Suppliers & Purchases", icon: "Truck", module: "suppliers" },
    ],
  },
  {
    title: "Sales",
    items: [
      { href: "/orders", label: "Orders", icon: "ShoppingBag", module: "orders" },
      { href: "/returns", label: "Returns & Cancellations", icon: "RotateCcw", module: "returns" },
      { href: "/payments", label: "Payments", icon: "CreditCard", module: "payments" },
      { href: "/customers", label: "Customers", icon: "Users", module: "customers" },
      { href: "/reviews", label: "Reviews", icon: "Star", module: "reviews" },
    ],
  },
  {
    title: "Customer Support",
    items: [
      { href: "/support", label: "Customer Inquiries", icon: "Headset", module: "support" },
      { href: "/support/settings", label: "Contact & Social Links", icon: "Contact", module: "support" },
    ],
  },
  {
    title: "Marketing & Promotions",
    items: [
      { href: "/promotions", label: "All Promotions", icon: "Megaphone", module: "promotions" },
      { href: "/promotions?kind=festival", label: "Festival Offers", icon: "PartyPopper", module: "promotions" },
      { href: "/promotions?kind=special", label: "Special Sales", icon: "Sparkles", module: "promotions" },
      { href: "/promotions?kind=discount_campaign", label: "Discount Campaigns", icon: "Percent", module: "promotions" },
      { href: "/flash-sales", label: "Flash Sales", icon: "Zap", module: "flash_sales" },
      { href: "/coupons", label: "Coupons", icon: "Ticket", module: "coupons" },
      { href: "/banners", label: "Hero & Promo Banners", icon: "Image", module: "banners" },
      { href: "/promotions/analytics", label: "Promotion Analytics", icon: "ChartLine", module: "promotions" },
    ],
  },
  {
    title: "Content",
    items: [
      { href: "/homepage", label: "Homepage Sections", icon: "LayoutTemplate", module: "cms" },
      { href: "/cms", label: "CMS Pages", icon: "FileText", module: "cms" },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/shipping", label: "Shipping & Delivery", icon: "MapPinned", module: "shipping" },
      { href: "/reports", label: "Reports", icon: "ChartColumn", module: "reports" },
      { href: "/notifications", label: "Notifications", icon: "Bell", module: "notifications" },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/admins", label: "Admin Accounts", icon: "UserCog", module: "admins" },
      { href: "/roles", label: "Roles & Permissions", icon: "ShieldCheck", module: "roles" },
      { href: "/audit-logs", label: "Audit Logs", icon: "ScrollText", module: "audit_logs" },
      { href: "/settings", label: "Settings", icon: "Settings", module: "settings" },
    ],
  },
];
