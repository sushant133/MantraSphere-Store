/** Homepage hero rules (pure: shared by the storefront, the dashboard and tests). */

export const HERO_MODES = ["auto", "default", "both"] as const;
export type HeroMode = (typeof HERO_MODES)[number];

export const HERO_MODE_LABELS: Record<HeroMode, string> = {
  auto: "Automatic — promotions when any are live, otherwise default banners",
  both: "Promotions followed by default banners",
  default: "Default banners only",
};

export const HERO_INTERVAL = { min: 2, max: 60, default: 6 };
export const HERO_MAX_SLIDES = 12;

export type Slide = {
  id: string;
  heading: string;
  subheading?: string;
  description?: string;
  buttonText?: string;
  link?: string;
  desktopImage?: string;
  mobileImage?: string;
  theme?: string;
  /** False for artwork that already contains its own text: only the image is shown. */
  showText?: boolean;
};

/** Built-in sample banners: used until default banners are created in the dashboard, so the hero is never empty. */
export const SAMPLE_SLIDES: readonly Slide[] = [
  {
    id: "sample-home",
    heading: "Everything your home needs",
    subheading: "Electronics, appliances, cookware and household essentials, delivered across Nepal.",
    buttonText: "Start shopping",
    link: "/products",
    desktopImage: "/hero/home-desktop.webp",
    mobileImage: "/hero/home-mobile.webp",
    theme: "navy",
  },
  {
    id: "sample-kitchen",
    heading: "Upgrade your kitchen",
    subheading: "Rice cookers, mixers, kettles and cookware for everyday cooking.",
    buttonText: "Shop kitchen appliances",
    link: "/category/kitchen-appliances",
    desktopImage: "/hero/kitchen-desktop.webp",
    mobileImage: "/hero/kitchen-mobile.webp",
    theme: "orange",
  },
  {
    id: "sample-electronics",
    heading: "Electronics for every room",
    subheading: "Televisions, speakers and accessories from brands you know.",
    buttonText: "Shop electronics",
    link: "/category/electronics",
    desktopImage: "/hero/electronics-desktop.webp",
    mobileImage: "/hero/electronics-mobile.webp",
    theme: "navy",
  },
];

/** Chooses what the hero shows. Never returns an empty list. */
export function pickHeroSlides(mode: HeroMode, promotional: Slide[], defaults: Slide[]): Slide[] {
  const fallback = defaults.length ? defaults : [...SAMPLE_SLIDES];
  const slides = mode === "default" ? fallback : mode === "both" ? [...promotional, ...fallback] : promotional.length ? promotional : fallback;
  return slides.slice(0, HERO_MAX_SLIDES);
}
