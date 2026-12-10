"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

type Result = { created: number; updated: number; errors: { row: number; error: string }[]; truncated?: boolean };

export function ProductImportForm() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const router = useRouter();
  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          setBusy(true);
          setResult(null);
          try {
            const res = await fetch("/api/admin/import/products", { method: "POST", body: fd });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error ?? "Import failed");
            setResult(body);
            toast.success(`Imported: ${body.created} created, ${body.updated} updated`);
            router.refresh();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input type="file" name="file" accept=".xlsx,.csv" required className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 file:py-2 file:text-navy" />
        <Button type="submit" disabled={busy} className="bg-brand text-white hover:bg-brand-600">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Import
        </Button>
      </form>
      {result && (
        <div className="rounded-xl border bg-white p-4 text-sm">
          <p>
            <b className="text-emerald-600">{result.created}</b> created · <b className="text-navy">{result.updated}</b> updated · <b className="text-rose-600">{result.errors.length}</b> rows with errors
            {result.truncated && " · only the first 2,000 rows were processed"}
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-2 max-h-64 overflow-auto text-xs text-rose-700">
              {result.errors.map((e) => (
                <li key={e.row}>Row {e.row}: {e.error}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
