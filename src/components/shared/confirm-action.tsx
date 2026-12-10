"use client";

import * as React from "react";
import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ActionState } from "./form";

/**
 * Button that runs a server action after an (optional) confirmation dialog.
 * `action` must be a server action already bound to its arguments.
 */
export function ActionButton({
  action,
  children,
  confirm,
  description,
  confirmLabel = "Confirm",
  variant = "outline",
  size = "sm",
  className,
  destructive,
  withReason,
  reasonLabel = "Reason",
  redirectTo,
}: {
  action: (reason?: string) => Promise<ActionState>;
  children: React.ReactNode;
  confirm?: string;
  description?: string;
  confirmLabel?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  destructive?: boolean;
  withReason?: boolean;
  reasonLabel?: string;
  redirectTo?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = () =>
    start(async () => {
      const res = await action(withReason ? reason : undefined);
      if (res?.ok) {
        if (res.message) toast.success(res.message);
        setOpen(false);
        if (res.redirect ?? redirectTo) router.push((res.redirect ?? redirectTo)!);
        else router.refresh();
      } else if (res) {
        toast.error(res.message);
      }
    });

  if (!confirm) {
    return (
      <Button type="button" variant={variant} size={size} className={className} disabled={pending} onClick={run}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {children}
      </Button>
    );
  }

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm}</AlertDialogTitle>
            {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
          </AlertDialogHeader>
          {withReason && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{reasonLabel}</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={run}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
