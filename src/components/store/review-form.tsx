"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, TextField, TextAreaField } from "@/components/shared/form";
import { submitReviewAction } from "@/actions/store";
import { cn } from "@/lib/utils";

export function ReviewForm({ productId }: { productId: string }) {
  const [rating, setRating] = useState(5);
  return (
    <ActionForm action={submitReviewAction} resetOnSuccess className="space-y-3 rounded-2xl bg-surface p-4">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div>
        <p className="mb-1 text-sm font-medium">Your rating</p>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} star`} className={cn("text-2xl", i <= rating ? "text-amber-400" : "text-slate-300")}>
              ★
            </button>
          ))}
        </div>
      </div>
      <TextField label="Title" name="title" maxLength={120} placeholder="Sum it up in a few words" />
      <TextAreaField label="Review" name="comment" required maxLength={2000} rows={3} placeholder="What did you like or dislike?" />
      <SubmitButton className="bg-navy">Submit review</SubmitButton>
    </ActionForm>
  );
}
