import { Schema, type InferSchemaType, type Types } from "mongoose";
import { defineModel, ObjectId, addressSchema } from "./_helpers";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "rejected",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["cod", "esewa", "khalti", "fonepay", "bank_transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "partially_refunded"] as const;

const orderItemSchema = new Schema(
  {
    product: { type: ObjectId, ref: "Product", required: true },
    variantId: ObjectId,
    variantLabel: String,
    name: { type: String, required: true },
    sku: String,
    image: String,
    category: { type: ObjectId, ref: "Category" },
    brand: { type: ObjectId, ref: "Brand" },
    unitPrice: { type: Number, required: true }, // price before campaign discount
    finalUnitPrice: { type: Number, required: true }, // after product-level campaign/flash sale
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true },
    costPrice: Number,
    promotion: { type: ObjectId, ref: "Promotion" },
    flashSale: { type: ObjectId, ref: "FlashSale" },
    discountLabel: String,
  },
  { _id: true },
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: "User", index: true },
    customer: {
      name: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, lowercase: true },
    },
    shippingAddress: { type: addressSchema, required: true },
    notes: String,
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true }, // Σ unitPrice × qty
    productDiscount: { type: Number, default: 0 }, // campaign + flash sale savings
    cartDiscount: { type: Number, default: 0 }, // cart-level promotions (BOGO, bundle, cart)
    couponDiscount: { type: Number, default: 0 },
    coupon: { id: { type: ObjectId, ref: "Coupon" }, code: String },
    shippingFee: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    taxInclusive: { type: Boolean, default: true },
    vatRate: { type: Number, default: 0 },
    total: { type: Number, required: true },
    appliedPromotions: [{ promotion: { type: ObjectId, ref: "Promotion" }, name: String, amount: Number, _id: false }],
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "pending", index: true },
    status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
    timeline: [
      {
        status: String,
        note: String,
        at: { type: Date, default: Date.now },
        by: { type: ObjectId, ref: "User" },
        _id: false,
      },
    ],
    shipment: {
      provider: String,
      trackingNumber: String,
      shippedAt: Date,
      deliveredAt: Date,
    },
    invoice: { type: ObjectId, ref: "Invoice" },
    stockRestored: { type: Boolean, default: false },
    ip: String,
  },
  { timestamps: true },
);
orderSchema.index({ createdAt: -1 });
orderSchema.index({ "customer.phone": 1 });
orderSchema.index({ "customer.email": 1 });
export type OrderDoc = InferSchemaType<typeof orderSchema> & { _id: Types.ObjectId };
export const Order = defineModel("Order", orderSchema);

/* --------------------------------- Payment -------------------------------- */
const paymentSchema = new Schema(
  {
    order: { type: ObjectId, ref: "Order", required: true, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ["initiated", "pending", "completed", "failed", "cancelled", "refunded", "partially_refunded"],
      default: "initiated",
      index: true,
    },
    gatewayRef: { type: String, index: true }, // transaction_uuid / pidx / PRN
    gatewayTransactionId: String,
    bankReference: String,
    verificationResponse: Schema.Types.Mixed,
    verifiedAt: Date,
    verifiedBy: { type: ObjectId, ref: "User" },
    failureReason: String,
    refunds: [
      {
        amount: Number,
        reason: String,
        reference: String,
        at: { type: Date, default: Date.now },
        by: { type: ObjectId, ref: "User" },
        _id: false,
      },
    ],
  },
  { timestamps: true },
);
paymentSchema.index({ createdAt: -1 });
export const Payment = defineModel("Payment", paymentSchema);

/* --------------------------------- Invoice -------------------------------- */
const invoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    order: { type: ObjectId, ref: "Order", required: true, unique: true },
    issuedAt: { type: Date, default: Date.now },
    company: { name: String, address: String, pan: String, vatNumber: String, phone: String, email: String },
    vatRegistered: Boolean,
    by: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export const Invoice = defineModel("Invoice", invoiceSchema);

/* ------------------------------ Return request ---------------------------- */
const returnSchema = new Schema(
  {
    order: { type: ObjectId, ref: "Order", required: true, index: true },
    user: { type: ObjectId, ref: "User", index: true },
    type: { type: String, enum: ["return", "cancellation"], required: true },
    items: [{ itemId: ObjectId, quantity: Number, _id: false }],
    reason: { type: String, required: true, maxlength: 1000 },
    images: [String],
    status: { type: String, enum: ["pending", "approved", "rejected", "completed"], default: "pending", index: true },
    adminNote: String,
    refundAmount: Number,
    handledBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export const ReturnRequest = defineModel("ReturnRequest", returnSchema);

/* --------------------------------- Counter -------------------------------- */
const counterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } });
export const Counter = defineModel("Counter", counterSchema);
