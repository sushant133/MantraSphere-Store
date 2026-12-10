import "server-only";
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { DEMO_MODE } from "@/lib/demo";
import { CmsPage, Notification, ShippingZone } from "@/models/system";
import { availablePaymentMethods, type SiteSettings } from "@/services/settings";

/** Pages the navigation always links to: used until an editor creates a CMS page with the same slug. */
const BUILT_IN_PAGES: Record<string, { title: string; body: string }> = {
  "contact-us": { title: "Contact Us", body: "Have a question about a product or an order? Our support team is here to help." },
  "shipping-information": {
    title: "Shipping Information",
    body: "We deliver across Nepal. The delivery fee and estimated time for your address are shown at checkout before you place your order.",
  },
};

/** A published CMS page, its built-in version if none was ever created, or null (missing or unpublished). */
export const getCmsPage = cache(async (slug: string) => {
  await connectDB();
  const doc = await CmsPage.findOne({ slug }).lean();
  if (doc) return doc.isPublished ? { title: doc.title, body: doc.body ?? "", faqs: doc.faqs ?? [], seo: doc.seo, updatedAt: doc.updatedAt as Date | null } : null;
  const builtIn = Object.hasOwn(BUILT_IN_PAGES, slug) ? BUILT_IN_PAGES[slug] : null;
  return builtIn && { ...builtIn, faqs: [], seo: undefined, updatedAt: null };
});

export async function getShippingZones() {
  await connectDB();
  return ShippingZone.find({ isActive: true }).sort({ priority: -1, name: 1 }).lean();
}

/** Short FAQ for the contact page, worded from the store's live settings. Editors can replace it on the CMS page. */
export async function defaultContactFaqs(s: SiteSettings) {
  const zones = await getShippingZones();
  const methods = availablePaymentMethods(s).map((m) => m.label);
  const times = zones.filter((z) => z.estimatedDays).map((z) => `${z.name}: ${z.estimatedDays}`);
  return [
    { question: "How do I place an order?", answer: "Add products to your cart, open the cart and choose Proceed to checkout. Enter your delivery address, pick a payment method and confirm. You can order as a guest or with an account." },
    { question: "Which payment methods are available?", answer: methods.length ? `We currently accept ${methods.join(", ")}.` : "The available payment methods are shown at checkout." },
    { question: "How long does delivery take?", answer: times.length ? times.join("\n") : `Usually ${s.shipping?.estimatedDays ?? "2-5 business days"}. The estimate for your address is shown at checkout.` },
    { question: "How can I track my order?", answer: "Open Order Tracking and enter your order number and the phone number used at checkout. Signed-in customers can also see every order under My Orders." },
    { question: "Can I cancel or return an order?", answer: "You can request a cancellation from My Orders until the order is shipped. For delivered items, see our Returns & Refunds page for what can be returned and when." },
    { question: "How are refunds processed?", answer: "Once a return or cancellation is approved, we refund the original payment method, or use a bank transfer for Cash on Delivery orders." },
  ];
}

export type ContactInfo = { phone?: string; email?: string; address?: string; hours?: string; isSample: boolean };

/**
 * Contact details to display. Only configured values are ever shown as real; in DEMO_MODE, when nothing
 * is configured, obviously fictional placeholders are returned with isSample so the UI can label them.
 */
export function contactInfo(s: SiteSettings): ContactInfo {
  const c = s.contact ?? {};
  if (DEMO_MODE && !c.phone && !c.email && !c.address)
    return { phone: "+977-XX-XXXXXXX", email: "support@example.com", address: "Street, City, Nepal", hours: c.hours, isSample: true };
  return { phone: c.phone, email: c.email, address: c.address, hours: c.hours, isSample: false };
}

export async function unreadCustomerCount(userId: string) {
  await connectDB();
  return Notification.countDocuments({ audience: "customer", user: userId, readBy: { $ne: userId } });
}
