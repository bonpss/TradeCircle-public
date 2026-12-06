"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { markContactSignalRead } from "@/lib/actions/contact-signals";

type SignalItem = {
  id: string;
  ticker: string;
  signal: string;
  created_at: string;
  read_at: string | null;
  actor: { username: string } | null;
};

type AdviceRequestItem = {
  id: string;
  ticker: string;
  requesterUsername: string;
  status: "pending" | "responded";
};

export function NotificationsBell() {
  const [items, setItems] = useState<SignalItem[] | null>(null);
  const [pendingSplits, setPendingSplits] = useState(0);
  const [pendingAdvice, setPendingAdvice] = useState<AdviceRequestItem[]>([]);
  const [pending, startTransition] = useTransition();
  const [refreshKey, setRefreshKey] = useState(0);
  const unreadCount = (items ?? []).filter((n) => !n.read_at).length + pendingSplits + pendingAdvice.length;

  // Fetch once on mount (refreshKey bump) so the unread badge shows without
  // opening the panel, and again whenever the popover is opened.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/notifications", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json() as Promise<{ items: SignalItem[]; pendingSplits?: number; pendingAdvice?: AdviceRequestItem[] }>;
      })
      .then((data) => {
        setItems(data.items);
        setPendingSplits(data.pendingSplits ?? 0);
        setPendingAdvice(data.pendingAdvice ?? []);
      })
      .catch((reason) => {
        if (reason?.name !== "AbortError") setItems([]);
      });
    return () => controller.abort();
  }, [refreshKey]);

  function markRead(id: string) {
    setItems((current) => (current ?? []).map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    startTransition(() => markContactSignalRead(id));
  }

  return (
    <Popover onOpenChange={(open) => open && setRefreshKey((k) => k + 1)}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label="Notifications"
            title="Notifications"
            data-tour="notifications"
          />
        }
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <Badge
            variant="destructive"
            className="absolute -top-1 -right-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px]"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </Badge>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-medium">Notifications</span>
          <Link href="/notifications" className="text-xs text-muted-foreground underline-offset-2 hover:underline">
            Tout voir
          </Link>
        </div>
        {pendingSplits > 0 && (
          <Link
            href="/admin/corporate-actions"
            className="flex items-center justify-between gap-3 border-b bg-primary/10 px-3 py-2 text-sm hover:bg-primary/20"
          >
            <span>
              🔔 {pendingSplits} split{pendingSplits > 1 ? "s" : ""} détecté{pendingSplits > 1 ? "s" : ""} en
              attente
            </span>
            <span className="text-primary underline">Voir</span>
          </Link>
        )}
        {pendingAdvice.map((request) => (
          <Link
            key={request.id}
            href={`/avis/${request.id}`}
            className="flex items-center justify-between gap-3 border-b bg-primary/10 px-3 py-2 text-sm hover:bg-primary/20"
          >
            <span>
              💬 {request.requesterUsername} te demande ton avis sur <span className="font-mono">{request.ticker}</span>
            </span>
            <span className="text-primary underline">Répondre</span>
          </Link>
        ))}
        <div className="max-h-96 divide-y overflow-y-auto">
          {items === null ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Chargement…</p>
          ) : items.length ? (
            items.map((n) => (
              <div key={n.id} className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="text-sm">
                  <strong>{n.actor?.username ?? "Un contact"}</strong> suggère de{" "}
                  <strong>{n.signal === "strengthen" ? "renforcer" : "vendre"}</strong> {n.ticker}
                  <div className="text-xs text-muted-foreground">
                    {new Date(n.created_at).toLocaleString("fr-FR")}
                  </div>
                </div>
                {!n.read_at && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Marquer comme lu"
                    disabled={pending}
                    onClick={() => markRead(n.id)}
                  >
                    <Check className="size-4" />
                  </Button>
                )}
              </div>
            ))
          ) : (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Aucune notification.</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
