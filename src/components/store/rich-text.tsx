/** Renders CMS text safely: paragraphs, "## " headings and "- " bullet lists. No raw HTML is ever injected. */
export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-foreground/85">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) return <h2 key={i} className="pt-2 text-lg font-bold text-navy">{b.slice(3)}</h2>;
        const lines = b.split("\n");
        if (lines.every((l) => l.trim().startsWith("- ")))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{l.trim().slice(2)}</li>)}
            </ul>
          );
        return <p key={i} className="whitespace-pre-line">{b}</p>;
      })}
    </div>
  );
}

export function FaqList({ faqs }: { faqs: { question?: string | null; answer?: string | null }[] }) {
  return (
    <div className="divide-y rounded-xl bg-white ring-1 ring-navy/10">
      {faqs.map((f, i) => (
        <details key={i} className="group">
          <summary className="flex cursor-pointer list-none items-start gap-3 p-4 font-semibold text-navy [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="text-brand transition-transform group-open:rotate-45">+</span>
            {f.question}
          </summary>
          <p className="whitespace-pre-line px-4 pb-4 pl-10 text-sm text-muted-foreground">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}
