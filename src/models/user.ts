import { Schema, type InferSchemaType, type Types } from "mongoose";
import { defineModel, ObjectId } from "./_helpers";

/* ---------------------------------- Role ---------------------------------- */
const roleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 300 },
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false },
    createdBy: { type: ObjectId, ref: "User" },
  },
  { timestamps: true },
);
export type RoleDoc = InferSchemaType<typeof roleSchema> & { _id: Types.ObjectId };
export const Role = defineModel("Role", roleSchema);

/* ---------------------------------- User ---------------------------------- */
/**
 * A single collection holds customers, admins and super admins (`kind`).
 * Staff and customer sessions are fully separate (different cookies & guards).
 */
const userSchema = new Schema(
  {
    kind: { type: String, enum: ["customer", "admin", "super_admin"], required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, index: true },
    username: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    avatar: { type: String },
    role: { type: ObjectId, ref: "Role" },
    permissions: { type: [String], default: [] },
    status: { type: String, enum: ["active", "inactive", "suspended", "blocked"], default: "active", index: true },
    lastLoginAt: { type: Date },
    marketingConsent: { type: Boolean, default: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    passwordChangedAt: { type: Date },
    createdBy: { type: ObjectId, ref: "User" },
    recentlyViewed: {
      type: [{ product: { type: ObjectId, ref: "Product" }, at: { type: Date, default: Date.now } }],
      default: [],
    },
  },
  { timestamps: true },
);
// The store has exactly one Super Admin and one Admin. The database refuses a second of either.
userSchema.index({ kind: -1 }, { name: "one_admin_one_super_admin", unique: true, partialFilterExpression: { kind: { $in: ["admin", "super_admin"] } } });
userSchema.index({ name: "text", email: "text", phone: "text" });
export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
export const User = defineModel("User", userSchema);

/* -------------------------------- Session --------------------------------- */
const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: "User", required: true, index: true },
    scope: { type: String, enum: ["customer", "staff"], required: true },
    expiresAt: { type: Date, required: true },
    ip: String,
    userAgent: String,
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = defineModel("Session", sessionSchema);

/* ------------------------------- LoginEvent ------------------------------- */
const loginEventSchema = new Schema(
  {
    user: { type: ObjectId, ref: "User", index: true },
    email: String,
    scope: { type: String, enum: ["customer", "staff"] },
    success: Boolean,
    reason: String,
    ip: String,
    userAgent: String,
    event: { type: String, enum: ["login", "logout", "failed"], default: "login" },
  },
  { timestamps: true },
);
loginEventSchema.index({ createdAt: -1 });
export const LoginEvent = defineModel("LoginEvent", loginEventSchema);
