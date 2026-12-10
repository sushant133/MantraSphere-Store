import Link from "next/link";
import { cn } from "@/lib/utils";
import { SafeImage } from "@/components/shared/safe-image";

type Banner = { heading: string; subheading?: string | null; buttonText?: string | null; link?: string | null; desktopImage?: string | null; mobileImage?: string | null; showText?: boolean | null };

/** Mid-page and category banners: artwork when uploaded, otherwise a plain navy strip. */
export function PromoBanner({ banner: b, className }: { banner: Banner; className?: string }) {
  const image = b.desktopImage || b.mobileImage;
  const text = b.showText !== false || !image;
  const cls = cn("relative flex items-center overflow-hidden rounded-2xl bg-navy p-6 text-white sm:p-10", image && "min-h-44 sm:min-h-56", className);
  const body = (
    <>
      {image && <SafeImage src={image} mobileSrc={b.mobileImage} alt={text ? "" : b.heading} className="absolute inset-0 size-full object-cover" />}
      {image && text && <span className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/60 to-transparent" />}
      {text && (
        <span className="relative block max-w-xl">
          <span className="block text-xl font-bold sm:text-2xl">{b.heading}</span>
          {b.subheading && <span className="mt-1 block text-white/85">{b.subheading}</span>}
          {b.buttonText && b.link && <span className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold">{b.buttonText}</span>}
        </span>
      )}
    </>
  );
  return b.link ? <Link href={b.link} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
