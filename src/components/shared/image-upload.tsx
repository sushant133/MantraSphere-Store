"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, X, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputCls } from "./form";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

async function upload(file: File, folder: string): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Only JPG, PNG, WEBP or AVIF images are allowed.");
  if (file.size > MAX_BYTES) throw new Error("Image must be 4 MB or smaller.");
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);
  const res = await fetch("/api/uploads", { method: "POST", body: fd });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Upload failed");
  return body.url as string;
}

/** Single image field: uploads to Cloudinary via /api/uploads, or accepts a pasted https URL. */
export function ImageField({ name, label, defaultValue, folder = "general", hint }: { name: string; label: string; defaultValue?: string | null; folder?: string; hint?: string }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={url} />
      <div className="flex items-start gap-3">
        <div className="relative grid size-24 shrink-0 place-items-center overflow-hidden rounded-lg border bg-surface">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-6 text-muted-foreground" />
          )}
          {url && (
            <button type="button" onClick={() => setUrl("")} className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5 shadow" aria-label="Remove image">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} Upload
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setManual((m) => !m)}>
              <Link2 className="size-4" /> Use URL
            </Button>
          </div>
          {manual && <input className={inputCls} placeholder="https://res.cloudinary.com/..." value={url} onChange={(e) => setUrl(e.target.value.trim())} />}
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={TYPES.join(",")}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          try {
            setUrl(await upload(f, folder));
            toast.success("Image uploaded");
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

/** Multi-image gallery editor (controlled). */
export function GalleryEditor({ value, onChange, folder = "products" }: { value: { url: string; alt?: string }[]; onChange: (v: { url: string; alt?: string }[]) => void; folder?: string }) {
  const [busy, setBusy] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {value.map((img, i) => (
          <div key={img.url + i} className="group relative aspect-square overflow-hidden rounded-lg border bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={img.alt ?? ""} className="size-full object-cover" />
            {i === 0 && <span className="absolute left-1 top-1 rounded bg-navy px-1.5 text-[10px] text-white">Main</span>}
            <div className="absolute inset-x-1 bottom-1 hidden justify-between group-hover:flex">
              <button type="button" className="rounded bg-white/90 px-1 text-xs" disabled={i === 0} onClick={() => { const v = [...value]; [v[i - 1], v[i]] = [v[i], v[i - 1]]; onChange(v); }}>
                ←
              </button>
              <button type="button" className="rounded bg-white/90 px-1 text-xs text-destructive" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="grid aspect-square place-items-center rounded-lg border border-dashed text-muted-foreground hover:border-navy hover:text-navy"
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
        </button>
      </div>
      <div className="flex gap-2">
        <input className={inputCls} placeholder="…or paste an https image URL" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (!/^https:\/\/.+/.test(urlInput.trim())) return toast.error("Enter a valid https URL");
            onChange([...value, { url: urlInput.trim() }]);
            setUrlInput("");
          }}
        >
          Add
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={TYPES.join(",")}
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (!files.length) return;
          setBusy(true);
          const added: { url: string }[] = [];
          for (const f of files) {
            try {
              added.push({ url: await upload(f, folder) });
            } catch (err) {
              toast.error(`${f.name}: ${(err as Error).message}`);
            }
          }
          onChange([...value, ...added]);
          setBusy(false);
        }}
      />
    </div>
  );
}
