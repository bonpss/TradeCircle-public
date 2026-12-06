import Link from "next/link";
import { signOut } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import { DesktopNav, MobileTabBar } from "@/components/nav-links";
import { NotificationsBell } from "@/components/notifications-bell";
import { Settings, LogOut } from "lucide-react";
import { getPendingInviteCount } from "@/lib/data";

export async function Header({ username }: { username: string }) {
  const pendingInvites = await getPendingInviteCount();

  // The tab bar is rendered as a sibling of <header>, not inside it: the
  // header's backdrop-filter would become the containing block of a
  // position:fixed child and pin the bar to the header instead of the viewport.
  return (
    <>
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4">
          <Link
            href="/home"
            className="shrink-0 font-heading font-semibold tracking-tight"
          >
            Tracle
          </Link>

          <DesktopNav pendingInvites={pendingInvites} />

          <div className="flex items-center gap-1">
            <Avatar className="mr-1 size-7 md:mr-2">
              <AvatarFallback className="text-xs">
                {username.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="mr-2 hidden text-sm font-medium md:inline">
              {username}
            </span>

            <ThemeToggle />
            <NotificationsBell />
            <Button
              variant="ghost"
              size="icon"
              nativeButton={false}
              render={<Link href="/settings" aria-label="Réglages" title="Réglages" data-tour="settings" />}
            >
              <Settings className="size-4" />
            </Button>
            <form action={signOut}>
              <Button variant="ghost" size="icon" type="submit" aria-label="Déconnexion" title="Déconnexion">
                <LogOut className="size-4" />
              </Button>
            </form>
          </div>
        </div>
      </header>
      <MobileTabBar pendingInvites={pendingInvites} />
    </>
  );
}
