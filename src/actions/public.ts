"use server";

import { connectDB } from "@/lib/db";
import { Inquiry } from "@/models/system";
import { getCustomer } from "@/lib/auth/session";
import { runAction, formToObject, type ActionResult } from "@/lib/action";
import { rateLimit } from "@/lib/rate-limit";
import { inquirySchema } from "@/lib/validations";
import { inquiryCategoryLabel } from "@/lib/contact";
import { notifyStaff } from "@/lib/notify";
import { sendEmail } from "@/lib/email";
import { getSettings } from "@/services/settings";
import { productsByIds } from "@/services/catalog";

/** Read-only: priced cards for a list of product ids (recently viewed / compare). */
export async function recentlyViewedCardsAction(ids: string[]) {
  if (!Array.isArray(ids)) return [];
  return productsByIds(ids.filter((x) => typeof x === "string").slice(0, 12), 12);
}

export async function submitInquiryAction(_: unknown, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const raw = formToObject(fd);
    const done = { ok: true as const, message: "Message sent. We will get back to you soon." };
    if (raw.website) return done; // honeypot
    const data = inquirySchema.parse(raw);
    await rateLimit("inquiry", 5, 3600);
    await connectDB();
    const customer = await getCustomer();
    await Inquiry.create({ ...data, user: customer?.id });

    const label = inquiryCategoryLabel(data.category);
    await notifyStaff("support", "inquiry", `New inquiry: ${data.subject}`, `${label} from ${data.name}`, "/support");
    const to = (await getSettings()).notifications?.adminEmails;
    if (to?.length)
      await sendEmail(to, `New inquiry: ${data.subject.replace(/[\r\n]+/g, " ")}`, [
        `${label} from ${data.name} (${data.email}, ${data.phone})${data.orderNumber ? `, order ${data.orderNumber}` : ""}`,
        data.message,
      ]);
    return done;
  });
}
