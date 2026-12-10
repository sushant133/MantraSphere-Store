"use client";

import Link from "next/link";
import { ChevronDown, Headset, HelpCircle, Mail, MapPinned, RotateCcw, Truck, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { HELP_LINKS } from "@/lib/store-nav";

const ICONS: Record<(typeof HELP_LINKS)[number]["icon"], LucideIcon> = { mail: Mail, faq: HelpCircle, truck: Truck, return: RotateCcw, track: MapPinned, support: Headset };

/** "Help & Support" text link in the upper bar. Phones have the same links in the main menu. */
export function HelpMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="group flex h-8 cursor-pointer items-center gap-1 font-medium text-white underline-offset-4 outline-none hover:underline focus-visible:underline data-popup-open:underline">
        Help & Support
        <ChevronDown className="size-3.5 transition-transform group-data-popup-open:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 p-2">
        {HELP_LINKS.map((l) => {
          const Icon = ICONS[l.icon];
          return (
            <DropdownMenuItem key={l.href} render={<Link href={l.href} />} className="cursor-pointer gap-3 px-3 py-2.5 text-navy">
              <Icon className="text-brand" /> {l.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
