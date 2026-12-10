"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { inputCls } from "./form";

/** Searchable multi-select that posts `name[]` hidden inputs (works in server-action forms). */
export function MultiSelect({ name, options, defaultValue = [], placeholder = "Search…", onChange }: { name: string; options: { value: string; label: string }[]; defaultValue?: string[]; placeholder?: string; onChange?: (v: string[]) => void }) {
  const [sel, setSel] = useState<string[]>(defaultValue);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const map = useMemo(() => new Map(options.map((o) => [o.value, o.label])), [options]);
  const matches = useMemo(() => {
    const t = q.toLowerCase();
    return options.filter((o) => !sel.includes(o.value) && (!t || o.label.toLowerCase().includes(t))).slice(0, 50);
  }, [q, options, sel]);
  const update = (v: string[]) => {
    setSel(v);
    onChange?.(v);
  };
  return (
    <div className="relative">
      {sel.map((v) => (
        <input key={v} type="hidden" name={`${name}[]`} value={v} />
      ))}
      {sel.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {sel.map((v) => (
            <span key={v} className="flex items-center gap-1 rounded-full bg-navy-50 py-0.5 pl-2.5 pr-1 text-xs text-navy">
              {map.get(v) ?? v}
              <button type="button" onClick={() => update(sel.filter((x) => x !== v))} className="rounded-full p-0.5 hover:bg-navy/10" aria-label="Remove">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className={inputCls}
      />
      {open && matches.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border bg-white py-1 shadow-lg">
          {matches.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  update([...sel, o.value]);
                  setQ("");
                }}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface"
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
