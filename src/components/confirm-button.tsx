"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions/positions";

export function ConfirmButton({
  action,
  confirmMessage,
  children,
  variant = "ghost",
  size = "sm",
  successMessage,
  className,
  "aria-label": ariaLabel,
}: {
  action: () => Promise<ActionResult>;
  confirmMessage: string;
  children: React.ReactNode;
  variant?: "ghost" | "destructive" | "outline";
  size?: "sm" | "icon-sm" | "icon-xs";
  /** Optional toast shown when the action succeeds. */
  successMessage?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      aria-label={ariaLabel}
      title={ariaLabel}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(confirmMessage)) return;
        startTransition(async () => {
          const result = await action();
          if (result.error) toast.error(result.error);
          else if (successMessage) toast.success(successMessage);
        });
      }}
    >
      {children}
    </Button>
  );
}
