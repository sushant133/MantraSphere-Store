import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { pickHeroSlides, SAMPLE_SLIDES } from "../src/lib/hero";
import { isSocialUrl, parseMapEmbed, whatsappUrl } from "../src/lib/contact";

const promo = [{ id: "p", heading: "Dashain" }];
const def = [{ id: "d", heading: "Default" }];
const ids = (s: { id: string }[]) => s.map((x) => x.id);

describe("hero slides", () => {
  it("shows promotions when live and defaults otherwise", () => {
    expect(ids(pickHeroSlides("auto", promo, def))).toEqual(["p"]);
    expect(ids(pickHeroSlides("auto", [], def))).toEqual(["d"]);
    expect(ids(pickHeroSlides("default", promo, def))).toEqual(["d"]);
    expect(ids(pickHeroSlides("both", promo, def))).toEqual(["p", "d"]);
  });
  it("falls back to samples whose images exist", () => {
    expect(pickHeroSlides("auto", [], [])).toEqual(SAMPLE_SLIDES);
    for (const s of SAMPLE_SLIDES) for (const f of [s.desktopImage, s.mobileImage]) expect(existsSync(`public${f}`)).toBe(true);
  });
});

describe("contact helpers", () => {
  it("accepts only the platform's own https links", () => {
    expect(isSocialUrl("facebook", "https://www.facebook.com/shop")).toBe(true);
    expect(isSocialUrl("facebook", "https://facebook.com.evil.test/")).toBe(false);
    expect(isSocialUrl("linkedin", "javascript:alert(1)")).toBe(false);
  });
  it("builds WhatsApp links", () => {
    expect(whatsappUrl("9812345678")).toBe("https://wa.me/9779812345678");
    expect(whatsappUrl("abc")).toBeNull();
  });
  it("extracts only Google embed URLs", () => {
    expect(parseMapEmbed('<iframe src="https://www.google.com/maps/embed?pb=1" width="600"></iframe>')).toBe("https://www.google.com/maps/embed?pb=1");
    expect(parseMapEmbed('<iframe src="https://evil.test/maps/embed"></iframe>')).toBeNull();
  });
});
