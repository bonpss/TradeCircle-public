"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Star, Users, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "cn";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that also mark this tab as active. */
  alsoActiveOn?: string[];
};

/**
 * Active-tab mapping:
 * - /home, /portfolios          → Dashboard (/portfolios is reached from /home)
 * - /portefeuille               → Portefeuille
 * - /watchlist                  → Watchlist
 * - /members, /contacts/*       → Membres (a member's portfolio)
 * Anything else (/settings…) highlights nothing.
 */
const NAV_ITEMS: NavItem[] = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard, alsoActiveOn: ["/portfolios"] },
  { href: "/portefeuille", label: "Portefeuille", icon: Wallet },
  { href: "/watchlist", label: "Watchlist", icon: Star },
  { href: "/members", label: "Membres", icon: Users, alsoActiveOn: ["/contacts"] },
];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isNavItemActive(pathname: string, item: NavItem) {
  return [item.href, ...(item.alsoActiveOn ?? [])].some((prefix) => matches(pathname, prefix));
}

function InviteBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "absolute flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-semibold leading-none text-white",
        className,
      )}
      aria-label={`${count} invitation${count > 1 ? "s" : ""} en attente`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Desktop header nav (md and up). */
export function DesktopNav({ pendingInvites }: { pendingInvites: number }) {
  const pathname = usePathname();
  return (
    <nav data-tour="nav" className="hidden flex-1 items-center justify-center gap-1 md:flex" aria-label="Navigation principale">
      {NAV_ITEMS.map((item) => {
        const active = isNavItemActive(pathname, item);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium hover:bg-muted hover:text-foreground",
              active ? "bg-muted text-foreground" : "text-muted-foreground",
            )}
          >
            <Icon className="size-4" />
            {item.label}
            {item.href === "/members" && <InviteBadge count={pendingInvites} className="-right-1 -top-1" />}
          </Link>
        );
      })}
    </nav>
  );
}

/** Fixed bottom tab bar (below md). */
export function MobileTabBar({ pendingInvites }: { pendingInvites: number }) {
  const pathname = usePathname();
  return (
    <nav
      data-tour="nav"
      className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
      aria-label="Navigation principale"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={active ? 2.5 : 2} />
                  {item.href === "/members" && (
                    <InviteBadge count={pendingInvites} className="-right-2.5 -top-1.5" />
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
