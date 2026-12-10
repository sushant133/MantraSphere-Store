export function offerHeadline(p: { discountType: string; discountValue?: number | null; valueType?: string | null }) {
  switch (p.discountType) {
    case "percentage":
      return `Up to ${p.discountValue}% off`;
    case "fixed":
      return `Rs. ${p.discountValue} off`;
    case "bogo":
      return "Buy 1 Get 1 Free";
    case "free_delivery":
      return "Free delivery";
    case "cart":
      return p.valueType === "fixed" ? `Rs. ${p.discountValue} off your cart` : `${p.discountValue}% off your cart`;
    case "bundle":
      return p.valueType === "fixed" ? `Save Rs. ${p.discountValue} on the bundle` : `${p.discountValue}% off the bundle`;
    default:
      return "Special offer";
  }
}

/** Human state of a campaign for dashboards (public visibility = "live" only). */
export function campaignState(p: { approvalStatus: string; isPublished: boolean; startsAt: Date | string; endsAt: Date | string }, now = new Date()): string {
  if (p.approvalStatus === "draft") return "draft";
  if (p.approvalStatus === "pending") return "pending";
  if (p.approvalStatus === "rejected") return "rejected";
  if (new Date(p.endsAt) <= now) return "expired";
  if (!p.isPublished) return "inactive";
  if (new Date(p.startsAt) > now) return "scheduled";
  return "live";
}
