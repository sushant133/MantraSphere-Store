import { Schema, type InferSchemaType, type Types } from "mongoose";
import { defineModel, ObjectId, imageSchema, seoSchema } from "./_helpers";

/* -------------------------------- Category -------------------------------- */
const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    parent: { type: ObjectId, ref: "Category", default: null, index: true },
    description: { type: String, maxlength: 1000 },
    image: { type: String },
    icon: { type: String },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true, index: true },
    isFeatured: { type: Boolean, default: false },
    seo: seoSchema,
  },
  { timestamps: true },
);
export type CategoryDoc = InferSchemaType<typeof categorySchema> & { _id: Types.ObjectId };
export const Category = defineModel("Category", categorySchema);

/* ---------------------------------- Brand --------------------------------- */
const brandSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    logo: String,
    description: { type: String, maxlength: 1000 },
    isActive: { type: Boolean, default: true },
    isFeatured: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export type BrandDoc = InferSchemaType<typeof brandSchema> & { _id: Types.ObjectId };
export const Brand = defineModel("Brand", brandSchema);

/* --------------------------------- Product -------------------------------- */
const variantSchema = new Schema({
  sku: { type: String, required: true, trim: true },
  color: { type: String, trim: true },
  size: { type: String, trim: true },
  price: { type: Number, min: 0 }, // overrides product selling price when set
  stock: { type: Number, default: 0, min: 0 },
  isActive: { type: Boolean, default: true },
});

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    shortDescription: { type: String, maxlength: 500 },
    description: { type: String, maxlength: 20000 },
    images: { type: [imageSchema], default: [] },
    specifications: { type: [{ key: String, value: String, _id: false }], default: [] },
    brand: { type: ObjectId, ref: "Brand", index: true },
    category: { type: ObjectId, ref: "Category", required: true, index: true },
    /** Category ancestors (root → leaf) for "products in this category tree" queries. */
    categoryPath: { type: [ObjectId], index: true, default: [] },
    regularPrice: { type: Number, required: true, min: 0 }, // MRP
    sellingPrice: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 }, // optional manual discount
    costPrice: { type: Number, min: 0 }, // for profit reports (never shown to customers)
    stock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5 },
    hasVariants: { type: Boolean, default: false },
    variants: { type: [variantSchema], default: [] },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0, index: true },
    viewCount: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false, index: true },
    isNewArrival: { type: Boolean, default: false },
    isBestSeller: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false },
    status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
    isActive: { type: Boolean, default: true },
    tags: { type: [String], default: [] },
    warranty: String,
    deliveryInfo: String,
    weightKg: Number,
    seo: seoSchema,
    createdBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
productSchema.index({ name: "text", tags: "text", sku: "text", shortDescription: "text" }, { weights: { name: 10, tags: 5, sku: 8 } });
productSchema.index({ status: 1, isActive: 1, createdAt: -1 });
productSchema.index({ sellingPrice: 1 });
export type ProductDoc = InferSchemaType<typeof productSchema> & { _id: Types.ObjectId };
export const Product = defineModel("Product", productSchema);

/* --------------------------------- Review --------------------------------- */
const reviewSchema = new Schema(
  {
    product: { type: ObjectId, ref: "Product", required: true, index: true },
    user: { type: ObjectId, ref: "User", required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    title: { type: String, maxlength: 120 },
    comment: { type: String, maxlength: 2000 },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    verifiedPurchase: { type: Boolean, default: false },
    showOnHomepage: { type: Boolean, default: false },
  },
  { timestamps: true },
);
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
export const Review = defineModel("Review", reviewSchema);

/* ---------------------------- Inventory movement --------------------------- */
const inventorySchema = new Schema(
  {
    product: { type: ObjectId, ref: "Product", required: true, index: true },
    variantId: { type: ObjectId },
    type: { type: String, enum: ["in", "out", "adjustment", "sale", "return", "cancel", "purchase"], required: true },
    quantity: { type: Number, required: true }, // signed delta
    before: Number,
    after: Number,
    reason: String,
    reference: String,
    supplier: { type: ObjectId, ref: "Supplier" },
    purchase: { type: ObjectId, ref: "Purchase" },
    order: { type: ObjectId, ref: "Order" },
    by: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
inventorySchema.index({ createdAt: -1 });
export const InventoryMovement = defineModel("InventoryMovement", inventorySchema);

/* -------------------------------- Supplier -------------------------------- */
const supplierSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    contactPerson: String,
    phone: String,
    email: String,
    address: String,
    panNumber: String,
    notes: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Supplier = defineModel("Supplier", supplierSchema);

const purchaseSchema = new Schema(
  {
    supplier: { type: ObjectId, ref: "Supplier", required: true },
    reference: String,
    items: [
      {
        product: { type: ObjectId, ref: "Product", required: true },
        variantId: ObjectId,
        quantity: { type: Number, min: 1, required: true },
        unitCost: { type: Number, min: 0, required: true },
        _id: false,
      },
    ],
    total: Number,
    purchasedAt: { type: Date, default: Date.now },
    notes: String,
    by: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export const Purchase = defineModel("Purchase", purchaseSchema);

/* ------------------------------- Stock alert ------------------------------ */
const stockAlertSchema = new Schema(
  {
    product: { type: ObjectId, ref: "Product", required: true, index: true },
    email: { type: String, required: true, lowercase: true },
    user: { type: ObjectId, ref: "User" },
    notifiedAt: Date,
  },
  { timestamps: true },
);
stockAlertSchema.index({ product: 1, email: 1 }, { unique: true });
export const StockAlert = defineModel("StockAlert", stockAlertSchema);
