import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

/**
 * Shared body of the 404 / error pages (app/not-found.tsx, app/error.tsx,
 * app/global-error.tsx and their (app) variants). Same look as EmptyState
 * (dashed border, muted icon bubble) so a "page introuvable" feels like the
 * rest of the app, not a framework default. Never shows the raw error
 * message — only the opaque `digest` (server-side log id) when present.
 */
export function ErrorState({
  icon: Icon,
  code,
  title,
  description,
  digest,
  action,
  className,
}: {
  icon: LucideIcon;
  code?: string;
  title: string;
  description: string;
  digest?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-card/60 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden="true" />
      </div>
      {code && <p className="font-heading text-sm font-semibold tracking-widest text-accent">{code}</p>}
      <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">{title}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        {action}
        <Link href="/home" className={buttonVariants({ variant: action ? "outline" : "default" })}>
          Retour à l’accueil
        </Link>
      </div>
      {digest && <p className="mt-2 font-mono text-[10px] text-muted-foreground/70">Réf. : {digest}</p>}
    </div>
  );
}
