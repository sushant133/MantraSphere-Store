import { Schema } from "mongoose";
import { defineModel, ObjectId, addressSchema } from "./_helpers";

const cartSchema = new Schema(
  {
    user: { type: ObjectId, ref: "User", unique: true, sparse: true },
    guestId: { type: String, unique: true, sparse: true },
    items: [
      {
        product: { type: ObjectId, ref: "Product", required: true },
        variantId: { type: ObjectId },
        quantity: { type: Number, min: 1, max: 99, required: true },
        addedAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
    couponCode: String,
    reminderSentAt: Date,
    convertedAt: Date,
  },
  { timestamps: true },
);
cartSchema.index({ updatedAt: -1 });
export const Cart = defineModel("Cart", cartSchema);

const wishlistSchema = new Schema(
  {
    user: { type: ObjectId, ref: "User", required: true, unique: true },
    products: [{ type: ObjectId, ref: "Product" }],
  },
  { timestamps: true },
);
export const Wishlist = defineModel("Wishlist", wishlistSchema);

const savedAddressSchema = new Schema(
  {
    user: { type: ObjectId, ref: "User", required: true, index: true },
    label: { type: String, default: "Home" },
    isDefault: { type: Boolean, default: false },
    address: { type: addressSchema, required: true },
  },
  { timestamps: true },
);
export const Address = defineModel("Address", savedAddressSchema);
