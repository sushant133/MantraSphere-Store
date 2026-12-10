import { readdirSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { imageOrStock, isStockImage, STOCK_SLUGS } from "../src/lib/stock-images";

describe("stock photos", () => {
  it("has exactly one file per listed category", () => {
    expect(readdirSync("public/stock").sort()).toEqual([...STOCK_SLUGS].map((s) => `${s}.webp`).sort());
  });

  it("prefers uploads, then the most specific category", () => {
    expect(imageOrStock("https://cdn.test/a.jpg", ["fans"])).toBe("https://cdn.test/a.jpg");
    expect(imageOrStock(null, ["fans", "electrical-equipment"])).toBe("/stock/fans.webp");
    expect(imageOrStock("", ["my-new-category", "lighting"])).toBe("/stock/lighting.webp");
    expect(imageOrStock(undefined, ["unknown", undefined])).toBeUndefined();
    expect(isStockImage("/stock/fans.webp")).toBe(true);
    expect(isStockImage("https://cdn.test/stock/a.jpg")).toBe(false);
  });
});
