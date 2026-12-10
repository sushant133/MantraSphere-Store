import mongoose, { Schema } from "mongoose";

export const { ObjectId } = Schema.Types;

function build<TSchema extends Schema>(name: string, schema: TSchema) {
  return mongoose.model(name, schema);
}

/** Registers a model once (safe across hot reloads) while keeping full schema type inference. */
export function defineModel<TSchema extends Schema>(name: string, schema: TSchema): ReturnType<typeof build<TSchema>> {
  return (mongoose.models[name] as ReturnType<typeof build<TSchema>>) ?? build(name, schema);
}

export const seoSchema = new Schema(
  { title: { type: String, trim: true, maxlength: 160 }, description: { type: String, trim: true, maxlength: 320 } },
  { _id: false },
);

export const imageSchema = new Schema(
  { url: { type: String, required: true }, alt: { type: String, default: "" }, publicId: { type: String } },
  { _id: false },
);

export const addressSchema = new Schema(
  {
    fullName: { type: String, trim: true },
    phone: { type: String, trim: true },
    province: { type: String, trim: true, required: true },
    district: { type: String, trim: true, required: true },
    municipality: { type: String, trim: true, required: true },
    ward: { type: Number, min: 1, max: 40, required: true },
    street: { type: String, trim: true, required: true },
    landmark: { type: String, trim: true },
  },
  { _id: false },
);
