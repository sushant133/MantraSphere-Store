/**
 * Seed script — idempotent (safe to run multiple times).
 *
 *   npm run seed                 # roles, settings, categories, locations, CMS pages, Super Admin
 *   npm run seed -- --samples    # also sample brands/products/coupon so the storefront has content
 *
 * The Super Admin is created from SEED_SUPER_ADMIN_* environment variables.
 * No credentials are hard-coded.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User, Role } from "../src/models/user";
import { Category, Brand, Product, InventoryMovement } from "../src/models/catalog";
import { Setting, CmsPage, Location, ShippingZone, ShippingProvider } from "../src/models/system";
import { Coupon } from "../src/models/marketing";
import { ALL_PERMISSIONS, MODULES, type Action } from "../src/lib/permissions";

const withSamples = process.argv.includes("--samples");
const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function perms(spec: Record<string, Action[] | "all">): string[] {
  const out: string[] = [];
  for (const [mod, acts] of Object.entries(spec)) {
    const def = MODULES.find((m) => m.key === mod);
    if (!def) throw new Error(`Unknown module ${mod}`);
    const list = acts === "all" ? (def.actions as readonly Action[]) : acts;
    for (const a of list) if ((def.actions as readonly Action[]).includes(a)) out.push(`${mod}:${a}`);
  }
  return out.filter((p) => ALL_PERMISSIONS.includes(p as never));
}

const ROLES: { name: string; description: string; permissions: string[] }[] = [
  {
    name: "Product Manager",
    description: "Manages catalog: products, categories, brands and pricing.",
    permissions: perms({ dashboard: ["view"], products: ["view", "create", "edit", "publish", "unpublish", "export", "import"], categories: "all", brands: "all", inventory: ["view"], reviews: ["view", "approve", "reject"] }),
  },
  {
    name: "Order Manager",
    description: "Processes orders, shipping, returns and invoices.",
    permissions: perms({ dashboard: ["view"], orders: ["view", "edit", "approve", "reject", "export"], returns: "all", invoices: "all", payments: ["view", "approve"], customers: ["view"], shipping: ["view"] }),
  },
  {
    name: "Inventory Manager",
    description: "Stock in/out, adjustments, suppliers and purchases.",
    permissions: perms({ dashboard: ["view"], products: ["view"], inventory: "all", suppliers: "all", reports: ["view"] }),
  },
  {
    name: "Marketing Manager",
    description: "Creates festival offers, flash sales, coupons and banners (subject to approval).",
    permissions: perms({ dashboard: ["view"], promotions: ["view", "create", "edit", "export"], flash_sales: ["view", "create", "edit"], coupons: ["view", "create", "edit"], banners: ["view", "create", "edit"], products: ["view"], reports: ["view"] }),
  },
  {
    name: "Customer Support",
    description: "Helps customers with orders, returns and reviews.",
    permissions: perms({ orders: ["view", "edit"], returns: ["view", "approve", "reject"], customers: ["view", "edit"], reviews: ["view", "approve", "reject"], support: ["view", "edit"], notifications: ["view"] }),
  },
  {
    name: "Accountant",
    description: "Payments, refunds, invoices and financial reports.",
    permissions: perms({ dashboard: ["view"], orders: ["view", "export"], payments: ["view", "approve", "edit", "export"], invoices: "all", reports: "all" }),
  },
  {
    name: "Content Manager",
    description: "Homepage, CMS pages and banners.",
    permissions: perms({ cms: "all", banners: "all", categories: ["view"] }),
  },
];

const CATEGORIES: [string, string[]][] = [
  ["Electronics", ["Televisions", "Audio & Speakers", "Mobile Accessories", "Computer Accessories"]],
  ["Electrical Equipment", ["Switches & Sockets", "Wires & Cables", "Stabilizers & Inverters", "Fans"]],
  ["Home Appliances", ["Refrigerators", "Washing Machines", "Water Heaters & Geysers", "Irons & Garment Care", "Vacuum Cleaners"]],
  ["Kitchen Appliances", ["Rice Cookers", "Mixer Grinders", "Electric Kettles", "Induction Cooktops", "Microwave Ovens"]],
  ["Utensils & Cookware", ["Pressure Cookers", "Non-stick Cookware", "Stainless Steel Utensils"]],
  ["Kitchen Accessories", ["Storage Containers", "Knives & Tools", "Water Bottles & Flasks"]],
  ["Lighting", ["LED Bulbs", "Tube Lights", "Emergency Lights"]],
  ["Household Products", ["Cleaning Supplies", "Home Organization"]],
];

const DISTRICTS: Record<string, string[]> = {
  "Koshi Province": ["Bhojpur", "Dhankuta", "Ilam", "Jhapa", "Khotang", "Morang", "Okhaldhunga", "Panchthar", "Sankhuwasabha", "Solukhumbu", "Sunsari", "Taplejung", "Terhathum", "Udayapur"],
  "Madhesh Province": ["Bara", "Dhanusha", "Mahottari", "Parsa", "Rautahat", "Saptari", "Sarlahi", "Siraha"],
  "Bagmati Province": ["Bhaktapur", "Chitwan", "Dhading", "Dolakha", "Kathmandu", "Kavrepalanchok", "Lalitpur", "Makwanpur", "Nuwakot", "Ramechhap", "Rasuwa", "Sindhuli", "Sindhupalchok"],
  "Gandaki Province": ["Baglung", "Gorkha", "Kaski", "Lamjung", "Manang", "Mustang", "Myagdi", "Nawalpur", "Parbat", "Syangja", "Tanahun"],
  "Lumbini Province": ["Arghakhanchi", "Banke", "Bardiya", "Dang", "Eastern Rukum", "Gulmi", "Kapilvastu", "Parasi", "Palpa", "Pyuthan", "Rolpa", "Rupandehi"],
  "Karnali Province": ["Dailekh", "Dolpa", "Humla", "Jajarkot", "Jumla", "Kalikot", "Mugu", "Salyan", "Surkhet", "Western Rukum"],
  "Sudurpashchim Province": ["Achham", "Baitadi", "Bajhang", "Bajura", "Dadeldhura", "Darchula", "Doti", "Kailali", "Kanchanpur"],
};

// Municipalities are suggestions only (customers can type any name). Verify ward counts before relying on them.
const MUNICIPALITIES: Record<string, [string, number][]> = {
  Kathmandu: [["Kathmandu Metropolitan City", 32], ["Budhanilkantha Municipality", 13], ["Chandragiri Municipality", 15], ["Dakshinkali Municipality", 9], ["Gokarneshwor Municipality", 9], ["Kageshwori Manohara Municipality", 9], ["Kirtipur Municipality", 10], ["Nagarjun Municipality", 10], ["Shankharapur Municipality", 9], ["Tarakeshwor Municipality", 11], ["Tokha Municipality", 11]],
  Lalitpur: [["Lalitpur Metropolitan City", 29], ["Godawari Municipality", 14], ["Mahalaxmi Municipality", 10], ["Konjyosom Rural Municipality", 5], ["Bagmati Rural Municipality", 7], ["Mahankal Rural Municipality", 6]],
  Bhaktapur: [["Bhaktapur Municipality", 10], ["Madhyapur Thimi Municipality", 9], ["Changunarayan Municipality", 9], ["Suryabinayak Municipality", 10]],
  Kaski: [["Pokhara Metropolitan City", 33]],
  Chitwan: [["Bharatpur Metropolitan City", 29]],
  Morang: [["Biratnagar Metropolitan City", 19]],
  Parsa: [["Birgunj Metropolitan City", 32]],
  Rupandehi: [["Butwal Sub-Metropolitan City", 19]],
  Sunsari: [["Dharan Sub-Metropolitan City", 20], ["Itahari Sub-Metropolitan City", 20]],
  Makwanpur: [["Hetauda Sub-Metropolitan City", 19]],
  Kailali: [["Dhangadhi Sub-Metropolitan City", 19]],
  Banke: [["Nepalgunj Sub-Metropolitan City", 23]],
  Dhanusha: [["Janakpurdham Sub-Metropolitan City", 25]],
};

const PAGES: { slug: string; title: string; body: string; faqs?: { question: string; answer: string }[] }[] = [
  { slug: "about-us", title: "About Us", body: "MantraSphere Mart is an online store based in Nepal offering electronics, electrical equipment, home and kitchen appliances, cookware and household essentials.\n\n## Our promise\n- Genuine products from trusted brands\n- Transparent prices in NPR\n- Delivery across all 7 provinces\n- Friendly local customer support\n\nEdit this page from the admin dashboard → CMS Pages." },
  { slug: "contact-us", title: "Contact Us", body: "Have a question about a product or an order? Reach out to our support team using the details below — we usually respond within one business day." },
  {
    slug: "faq",
    title: "Frequently Asked Questions",
    body: "Answers to common questions about ordering, delivery and payments.",
    faqs: [
      { question: "How do I place an order?", answer: "Add products to your cart, open the cart and choose Proceed to checkout. Enter your delivery address, pick a payment method and confirm. You can order as a guest or with an account." },
      { question: "Which payment methods do you accept?", answer: "Cash on Delivery and any online methods shown at checkout (for example eSewa, Khalti or Fonepay, when enabled)." },
      { question: "How long does delivery take?", answer: "Delivery times depend on your location and are shown at checkout before you place your order." },
      { question: "Can I return a product?", answer: "Yes, eligible products can be returned within 7 days of delivery. Please see our Return & Refund Policy." },
      { question: "How do I track my order?", answer: "Use the Track Order page with your order number and phone number, or view it under My Orders if you have an account." },
      { question: "How do I cancel an order?", answer: "Request a cancellation from My Orders before the order is shipped." },
      { question: "How are refunds processed?", answer: "Approved refunds go back to the original payment method, or by bank transfer for Cash on Delivery orders." },
    ],
  },
  { slug: "shipping-information", title: "Shipping Information", body: "We deliver across Nepal. The delivery fee and estimated time for your address are shown at checkout before you place your order.\n\n## After you order\n- We confirm your order before dispatch\n- You can follow its progress on the Order Tracking page\n- Please keep your phone reachable on the day of delivery" },
  { slug: "privacy-policy", title: "Privacy Policy", body: "This page describes how MantraSphere Mart collects and uses personal information.\n\n## Information we collect\n- Name, phone, email and delivery address you provide at checkout or registration\n- Order and payment status information (we do not store card or wallet credentials)\n\n## How we use it\n- To process and deliver your orders\n- To send order updates, and marketing emails only if you opt in\n\n## Contact\nContact us to access, correct or delete your data.\n\nIMPORTANT: Have this policy reviewed by a qualified legal advisor before launch." },
  { slug: "terms-and-conditions", title: "Terms & Conditions", body: "By using MantraSphere Mart you agree to these terms.\n\n## Orders\nAll orders are subject to availability and confirmation. Prices are in Nepalese Rupees (NPR).\n\n## Pricing errors\nIf a product is listed at an incorrect price we may cancel the order and refund any payment.\n\nIMPORTANT: Have these terms reviewed by a qualified legal advisor before launch." },
  { slug: "return-refund-policy", title: "Return & Refund Policy", body: "## Returns\n- Request a return within 7 days of delivery from My Orders\n- Items must be unused, with original packaging and accessories\n- Some items (e.g. hygiene products) may not be returnable\n\n## Refunds\nApproved refunds are issued to the original payment method or by bank transfer for Cash on Delivery orders.\n\nIMPORTANT: Adjust this policy to match your actual business process." },
];

type SampleProduct = { name: string; cat: string; brand: string; mrp: number; price: number; stock: number; specs: [string, string][]; flags?: Partial<Record<"isFeatured" | "isNewArrival" | "isBestSeller" | "isTrending", boolean>>; variants?: { color?: string; size?: string; price?: number; stock: number }[]; desc: string };
const SAMPLES: SampleProduct[] = [
  { name: "Samsung 43\" Crystal 4K UHD Smart TV", cat: "Televisions", brand: "Samsung", mrp: 74990, price: 68990, stock: 12, specs: [["Screen size", "43 inch"], ["Resolution", "3840 × 2160"], ["Smart TV", "Tizen OS"], ["HDMI ports", "3"]], flags: { isFeatured: true, isBestSeller: true }, desc: "Crisp 4K picture with Crystal Processor, HDR and built-in streaming apps." },
  { name: "LG 32\" HD Ready LED TV", cat: "Televisions", brand: "LG", mrp: 32990, price: 29990, stock: 20, specs: [["Screen size", "32 inch"], ["Resolution", "1366 × 768"], ["Speakers", "10 W"]], desc: "Reliable HD Ready LED TV for bedrooms and small living rooms." },
  { name: "Sony SRS-XB13 Portable Bluetooth Speaker", cat: "Audio & Speakers", brand: "Sony", mrp: 7999, price: 6999, stock: 30, specs: [["Battery", "Up to 16 hours"], ["Water resistance", "IP67"]], flags: { isTrending: true }, variants: [{ color: "Black", stock: 12 }, { color: "Blue", stock: 10 }, { color: "Coral", stock: 8 }], desc: "Compact EXTRA BASS speaker that goes anywhere." },
  { name: "Philips 20W LED Tube Light (Pack of 4)", cat: "Tube Lights", brand: "Philips", mrp: 2400, price: 1999, stock: 80, specs: [["Wattage", "20 W"], ["Colour temperature", "6500 K"]], desc: "Bright, energy-efficient LED batten lights." },
  { name: "Philips 9W LED Bulb (Pack of 6)", cat: "LED Bulbs", brand: "Philips", mrp: 1350, price: 1150, stock: 120, specs: [["Wattage", "9 W"], ["Base", "B22"]], flags: { isBestSeller: true }, desc: "Long-lasting cool daylight LED bulbs." },
  { name: "Havells 1200mm Ceiling Fan", cat: "Fans", brand: "Havells", mrp: 6500, price: 5650, stock: 25, specs: [["Sweep", "1200 mm"], ["Speed", "380 RPM"]], variants: [{ color: "White", stock: 15 }, { color: "Brown", stock: 10 }], desc: "High air delivery ceiling fan with durable motor." },
  { name: "Panasonic 1.8L Electric Rice Cooker", cat: "Rice Cookers", brand: "Panasonic", mrp: 5990, price: 5290, stock: 40, specs: [["Capacity", "1.8 L"], ["Power", "660 W"], ["Keep warm", "Yes"]], flags: { isFeatured: true, isBestSeller: true }, desc: "Cook fluffy rice every time with automatic keep-warm." },
  { name: "Prestige Iris 750W Mixer Grinder", cat: "Mixer Grinders", brand: "Prestige", mrp: 7495, price: 6295, stock: 18, specs: [["Power", "750 W"], ["Jars", "3 + 1 juicer jar"]], desc: "Powerful mixer grinder for chutneys, masalas and juices." },
  { name: "Philips 1.5L Stainless Steel Electric Kettle", cat: "Electric Kettles", brand: "Philips", mrp: 3495, price: 2895, stock: 50, specs: [["Capacity", "1.5 L"], ["Power", "1800 W"], ["Auto shut-off", "Yes"]], flags: { isNewArrival: true }, desc: "Boils water fast with safe auto shut-off." },
  { name: "Prestige PIC 20 Induction Cooktop", cat: "Induction Cooktops", brand: "Prestige", mrp: 4995, price: 4295, stock: 22, specs: [["Power", "1600 W"], ["Presets", "Indian menu options"]], flags: { isTrending: true }, desc: "Energy-efficient induction cooking with preset menus." },
  { name: "LG 20L Solo Microwave Oven", cat: "Microwave Ovens", brand: "LG", mrp: 15990, price: 13990, stock: 9, specs: [["Capacity", "20 L"], ["Type", "Solo"]], desc: "Reheat, defrost and cook with ease." },
  { name: "Hawkins Classic Aluminium Pressure Cooker", cat: "Pressure Cookers", brand: "Hawkins", mrp: 3200, price: 2850, stock: 60, specs: [["Material", "Aluminium"]], variants: [{ size: "3 L", price: 2850, stock: 25 }, { size: "5 L", price: 3450, stock: 20 }, { size: "8 L", price: 4250, stock: 15 }], flags: { isBestSeller: true }, desc: "Trusted pressure cooker for everyday Nepali kitchens." },
  { name: "Prestige Omega Non-stick Cookware Set (3 pcs)", cat: "Non-stick Cookware", brand: "Prestige", mrp: 5995, price: 4995, stock: 15, specs: [["Pieces", "Kadai, Fry pan, Tawa"], ["Induction base", "Yes"]], flags: { isNewArrival: true }, desc: "PFOA-free non-stick set that works on gas and induction." },
  { name: "Milton Thermosteel Flask 1L", cat: "Water Bottles & Flasks", brand: "Milton", mrp: 1650, price: 1450, stock: 70, specs: [["Capacity", "1 L"], ["Hot/cold", "24 hours"]], desc: "Keeps drinks hot or cold for up to 24 hours." },
  { name: "Samsung 253L Double Door Refrigerator", cat: "Refrigerators", brand: "Samsung", mrp: 52990, price: 47990, stock: 6, specs: [["Capacity", "253 L"], ["Type", "Frost free"], ["Inverter", "Digital Inverter"]], flags: { isFeatured: true }, desc: "Frost-free refrigerator with Digital Inverter compressor." },
  { name: "LG 7kg Fully Automatic Top Load Washing Machine", cat: "Washing Machines", brand: "LG", mrp: 48990, price: 43990, stock: 7, specs: [["Capacity", "7 kg"], ["Type", "Top load"]], desc: "Smart Inverter washing machine with multiple wash programs." },
  { name: "Baltra 15L Instant Water Geyser", cat: "Water Heaters & Geysers", brand: "Baltra", mrp: 14500, price: 12900, stock: 10, specs: [["Capacity", "15 L"], ["Power", "2000 W"]], flags: { isNewArrival: true }, desc: "Hot water in minutes for winter mornings." },
  { name: "Philips Dry Iron GC1905", cat: "Irons & Garment Care", brand: "Philips", mrp: 2495, price: 2095, stock: 35, specs: [["Power", "1440 W"], ["Soleplate", "Non-stick"]], desc: "Lightweight dry iron with non-stick soleplate." },
  { name: "CG 1000VA Voltage Stabilizer", cat: "Stabilizers & Inverters", brand: "CG", mrp: 6500, price: 5800, stock: 14, specs: [["Capacity", "1000 VA"], ["Input range", "140-280 V"]], desc: "Protect your appliances from voltage fluctuation." },
  { name: "Havells 6A Modular Switch (Pack of 10)", cat: "Switches & Sockets", brand: "Havells", mrp: 1100, price: 950, stock: 200, specs: [["Rating", "6 A"], ["Type", "1-way"]], desc: "Durable modular switches for modern homes." },
  { name: "Philips Rechargeable Emergency LED Light", cat: "Emergency Lights", brand: "Philips", mrp: 2200, price: 1890, stock: 45, specs: [["Backup", "Up to 4 hours"]], flags: { isTrending: true }, desc: "Stay lit during load shedding and power cuts." },
  { name: "Steel Storage Container Set (5 pcs)", cat: "Storage Containers", brand: "Milton", mrp: 2800, price: 2350, stock: 40, specs: [["Pieces", "5"], ["Material", "Stainless steel"]], desc: "Airtight containers to keep pantry items fresh." },
];

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  await mongoose.connect(uri);
  console.log("Connected.");
  await Promise.all([User, Role, Category, Brand, Product, Setting, CmsPage, Location, ShippingZone, ShippingProvider, Coupon, InventoryMovement].map((m) => (m as typeof User).syncIndexes()));

  // Settings
  await Setting.updateOne(
    { key: "site" },
    {
      $setOnInsert: {
        key: "site",
        storeName: "MantraSphere Mart",
        company: { name: "MantraSphere Innovations" },
        announcement: { enabled: true, text: "Free delivery inside Kathmandu Valley on orders above Rs. 5,000" },
        contact: { hours: "Sun–Fri, 10:00–18:00", responseTime: "Within 1 business day" },
      },
    },
    { upsert: true },
  );

  // Roles
  for (const r of ROLES) {
    await Role.updateOne({ slug: slug(r.name) }, { $setOnInsert: { name: r.name, slug: slug(r.name), description: r.description, permissions: r.permissions, isSystem: false } }, { upsert: true });
  }
  console.log(`Roles: ${ROLES.length}`);

  // Super Admin
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 12) throw new Error("SEED_SUPER_ADMIN_PASSWORD must be at least 12 characters.");
    const exists = await User.findOne({ email });
    const anySuper = await User.findOne({ kind: "super_admin" }).select("email").lean();
    if (exists) {
      if (exists.kind !== "super_admin") throw new Error(`${email} exists but is not the Super Admin.`);
      console.log("Super Admin already exists (password unchanged).");
    } else if (anySuper) {
      // Only one Super Admin is ever created by the seed.
      console.log(`A Super Admin already exists (${anySuper.email}); not creating another.${process.argv.includes("--demo") ? "" : " Use --demo to move it to the demo login."}`);
    } else {
      await User.create({
        kind: "super_admin",
        name: process.env.SEED_SUPER_ADMIN_NAME ?? "Super Admin",
        email,
        username: process.env.SEED_SUPER_ADMIN_USERNAME ?? "superadmin",
        passwordHash: await bcrypt.hash(password, 12),
        status: "active",
      });
      console.log(`Super Admin created: ${email}`);
    }
  } else {
    console.warn("SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD not set — Super Admin NOT created.");
  }

  // Demo accounts (demo website only): published credentials shown on the login pages.
  if (process.argv.includes("--demo")) {
    const env = (k: string) => process.env[k]?.trim();
    // Move the existing Super Admin to the published demo email/password.
    if (email && password) {
      const sa = await User.find({ kind: "super_admin" });
      if (sa.length === 1 && sa[0].email !== email) {
        sa[0].email = email;
        sa[0].passwordHash = await bcrypt.hash(password, 12);
        await sa[0].save();
        console.log(`Super Admin moved to demo login: ${email}`);
      } else if (sa.length === 1) {
        sa[0].passwordHash = await bcrypt.hash(password, 12);
        await sa[0].save();
        console.log("Super Admin demo password synced.");
      }
    }
    const custEmail = env("DEMO_CUSTOMER_EMAIL")?.toLowerCase();
    const custPw = env("DEMO_CUSTOMER_PASSWORD");
    if (custEmail && custPw) {
      await User.updateOne(
        { email: custEmail },
        { $set: { kind: "customer", status: "active", passwordHash: await bcrypt.hash(custPw, 12) }, $setOnInsert: { name: "Demo Customer", email: custEmail, phone: "9800000000" } },
        { upsert: true },
      );
      console.log(`Demo customer ready: ${custEmail}`);
    }
    const admEmail = env("DEMO_ADMIN_EMAIL")?.toLowerCase();
    const admPw = env("DEMO_ADMIN_PASSWORD");
    if (admEmail && admPw) {
      const role = await Role.findOne({ slug: "order-manager" });
      await User.updateOne(
        { email: admEmail },
        { $set: { kind: "admin", status: "active", role: role?._id, passwordHash: await bcrypt.hash(admPw, 12) }, $setOnInsert: { name: "Demo Order Manager", email: admEmail, username: "demoadmin", permissions: [] } },
        { upsert: true },
      );
      console.log(`Demo admin (Order Manager) ready: ${admEmail}`);
    }
  }

  // Categories
  let order = 0;
  const catIds = new Map<string, mongoose.Types.ObjectId>();
  for (const [root, children] of CATEGORIES) {
    const r = await Category.findOneAndUpdate({ slug: slug(root) }, { $setOnInsert: { name: root, slug: slug(root), parent: null, order: order++, isPublished: true, isFeatured: true } }, { upsert: true, returnDocument: "after" });
    catIds.set(root, r._id as mongoose.Types.ObjectId);
    let o = 0;
    for (const c of children) {
      const ch = await Category.findOneAndUpdate({ slug: slug(c) }, { $setOnInsert: { name: c, slug: slug(c), parent: r._id, order: o++, isPublished: true } }, { upsert: true, returnDocument: "after" });
      catIds.set(c, ch._id as mongoose.Types.ObjectId);
    }
  }
  console.log(`Categories: ${catIds.size}`);

  // Locations
  for (const [prov, districts] of Object.entries(DISTRICTS)) {
    const p = await Location.findOneAndUpdate({ type: "province", name: prov }, { $setOnInsert: { type: "province", name: prov } }, { upsert: true, returnDocument: "after" });
    for (const d of districts) {
      const dd = await Location.findOneAndUpdate({ type: "district", name: d, parent: p._id }, { $setOnInsert: { type: "district", name: d, parent: p._id } }, { upsert: true, returnDocument: "after" });
      for (const [m, wards] of MUNICIPALITIES[d] ?? []) {
        await Location.updateOne({ type: "municipality", name: m, parent: dd._id }, { $setOnInsert: { type: "municipality", name: m, parent: dd._id, wards } }, { upsert: true });
      }
    }
  }
  console.log("Locations: 7 provinces, 77 districts");

  // Shipping
  if (!(await ShippingZone.estimatedDocumentCount())) {
    await ShippingZone.create([
      { name: "Kathmandu Valley", provinces: ["Bagmati Province"], districts: ["Kathmandu", "Lalitpur", "Bhaktapur"], fee: 100, freeAbove: 5000, estimatedDays: "1-2 business days", priority: 10 },
      { name: "Rest of Nepal", provinces: [], districts: [], fee: 200, freeAbove: 15000, estimatedDays: "3-6 business days", priority: 0 },
    ]);
  }
  if (!(await ShippingProvider.estimatedDocumentCount())) await ShippingProvider.create({ name: "MantraSphere Delivery", isActive: true });

  // CMS
  for (const p of PAGES) await CmsPage.updateOne({ slug: p.slug }, { $setOnInsert: { ...p, isPublished: true } }, { upsert: true });
  console.log(`CMS pages: ${PAGES.length}`);

  if (withSamples) {
    const brandIds = new Map<string, mongoose.Types.ObjectId>();
    for (const b of [...new Set(SAMPLES.map((s) => s.brand))]) {
      const doc = await Brand.findOneAndUpdate({ slug: slug(b) }, { $setOnInsert: { name: b, slug: slug(b), isActive: true, isFeatured: true } }, { upsert: true, returnDocument: "after" });
      brandIds.set(b, doc._id as mongoose.Types.ObjectId);
    }
    let created = 0;
    for (const [idx, s] of SAMPLES.entries()) {
      const cat = catIds.get(s.cat)!;
      const parent = (await Category.findById(cat).lean())!.parent;
      const sku = `MS-${slug(s.brand).slice(0, 3).toUpperCase()}-${String(idx + 1).padStart(4, "0")}`;
      if (await Product.exists({ $or: [{ sku }, { slug: slug(s.name) }] })) continue;
      const variants = (s.variants ?? []).map((v, i) => ({ sku: `${sku}-${i + 1}`, color: v.color, size: v.size, price: v.price, stock: v.stock, isActive: true }));
      const p = await Product.create({
        name: s.name,
        slug: slug(s.name),
        sku,
        shortDescription: s.desc,
        description: `${s.desc}\n\nSample product created by the seed script — replace with your real catalogue, images and prices.`,
        category: cat,
        categoryPath: parent ? [parent, cat] : [cat],
        brand: brandIds.get(s.brand),
        regularPrice: s.mrp,
        sellingPrice: s.price,
        costPrice: Math.round(s.price * 0.78),
        stock: variants.length ? 0 : s.stock,
        hasVariants: variants.length > 0,
        variants,
        specifications: s.specs.map(([key, value]) => ({ key, value })),
        tags: ["sample", s.brand.toLowerCase()],
        status: "published",
        isActive: true,
        warranty: "1 year manufacturer warranty",
        ...s.flags,
      });
      if (!variants.length) await InventoryMovement.create({ product: p._id, type: "in", quantity: s.stock, before: 0, after: s.stock, reason: "Seed opening stock" });
      created++;
    }
    await Coupon.updateOne(
      { code: "WELCOME10" },
      { $setOnInsert: { code: "WELCOME10", description: "10% off your first order (max Rs. 1,000)", category: "first_order", type: "percentage", value: 10, maxDiscount: 1000, minOrderValue: 2000, perCustomerLimit: 1, isActive: true } },
      { upsert: true },
    );
    console.log(`Sample products created: ${created} (+ WELCOME10 coupon)`);
  }

  await mongoose.disconnect();
  console.log("Seed complete.");
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
