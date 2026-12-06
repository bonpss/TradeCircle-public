import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Lightweight route skeletons shown by loading.tsx while a server page
 * (quotes, Supabase) streams in. `data-tour-loading` tells the guided tour
 * the real content — and its targets — is still on its way.
 */

function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-8 w-full" />
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

function ActionSkeleton() {
  return (
    <div className="flex justify-end">
      <Skeleton className="h-8 w-40" />
    </div>
  );
}

export function PortfolioSkeleton() {
  return (
    <div className="flex flex-col gap-4" data-tour-loading aria-busy="true" aria-label="Chargement">
      <Card>
        <CardHeader className="flex flex-col gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-56 w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
      <ActionSkeleton />
      <TableSkeleton />
    </div>
  );
}

export function WatchlistSkeleton() {
  return (
    <div className="flex flex-col gap-4" data-tour-loading aria-busy="true" aria-label="Chargement">
      <ActionSkeleton />
      <TableSkeleton rows={6} />
    </div>
  );
}

export function MembersSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      data-tour-loading
      aria-busy="true"
      aria-label="Chargement"
    >
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-24" />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </CardContent>
      </Card>
      <div className="flex flex-col gap-6">
        {Array.from({ length: 3 }, (_, i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-5 w-48" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-9 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
