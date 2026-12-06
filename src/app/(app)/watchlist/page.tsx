import { requireProfile } from "@/lib/profile";
import { getWatchlist } from "@/lib/data";
import { AddWatchlistDialog } from "@/components/add-watchlist-dialog";
import { WatchlistTourDemo } from "@/components/watchlist-tour-demo";
import { WatchlistTable } from "@/components/watchlist-table";

export default async function WatchlistPage() {
  const { profile } = await requireProfile();

  const watchlist = await getWatchlist(profile.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Watchlist</h1>
          <p className="text-sm text-muted-foreground">
            Les titres que tu surveilles et tes zones d&apos;achat cibles.
          </p>
        </div>
        <div data-tour="watchlist-add">
          <AddWatchlistDialog />
        </div>
      </div>
      {watchlist.length === 0 ? (
        <WatchlistTourDemo />
      ) : (
        <div data-tour="watchlist-list">
          <WatchlistTable items={watchlist} />
        </div>
      )}
    </div>
  );
}
