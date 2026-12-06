import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getPrices } from "@/lib/prices";
import { getFxRates } from "@/lib/fx";
import {
  calculateConvertedAmount,
  calculateWatchlistGap,
  rankCircleBuyZones,
  type BuyZoneRankingItem,
} from "@/lib/portfolio-calculations";
import { getPortfolioHistory } from "@/lib/portfolio-history";
import type { HistoryRange } from "@/lib/history-core";

export type PositionView = {
  id: string;
  ticker: string;
  name: string | null;
  isin: string | null;
  currency: string | null;
  // null for a contact's position when their `show_amounts` is off — see
  // get_contact_position_metrics() in 0021_restrict_contact_read_access.sql,
  // which never returns the raw value to the database layer in that case.
  entry_price: number | null;
  quantity: number | null;
  entry_date: string;
  current_price: number | null;
  performance_pct: number | null;
  performance_value: number | null;
  invested_value: number | null;
  current_value: number | null;
  portfolio_weight: number | null;
  orders: TransactionView[];
  asset_category: "Action" | "ETF" | "Crypto" | "À classer";
};

export type TransactionView = {
  id: string;
  price: number;
  quantity: number | null;
  trade_date: string;
  currency: string | null;
  kind: string;
};

function classifyAsset(quoteType: string | null | undefined, ticker: string): PositionView["asset_category"] {
  const type = quoteType?.toUpperCase();
  if (type === "CRYPTOCURRENCY" || /-(USD|EUR|USDT)$/.test(ticker.toUpperCase())) return "Crypto";
  if (type === "ETF" || type === "MUTUALFUND") return "ETF";
  if (type === "EQUITY") return "Action";
  return "À classer";
}

export type WatchlistView = {
  id: string;
  ticker: string;
  name: string | null;
  isin: string | null;
  currency: string | null;
  entry_price: number | null;
  current_price: number | null;
  performance_pct: number | null;
  is_buy_zone: boolean | null;
  note: string | null;
  // "Je partage cet avis" (issue #38). `endorsement_count` is null when the
  // total is masked for the current viewer (anti-herd-effect guard: a
  // reader who hasn't endorsed this note yet never gets the number — see
  // get_watchlist_endorsement_count() in 0022_watchlist_notes_endorsements.sql).
  endorsement_count: number | null;
  endorsed_by_viewer: boolean;
};

function computePositions(
  rows: {
    id: string;
    ticker: string;
    name: string | null;
    isin: string | null;
    currency: string | null;
    entry_price: number;
    quantity: number | null;
    entry_date: string;
  }[],
  prices: Map<string, { price: number; currency: string; name: string | null; quoteType?: string | null } | null>,
  fxRates: Map<string, number | null>,
  displayCurrency: string,
  ordersByPosition: Map<string, TransactionView[]>,
): PositionView[] {
  const positions = rows.map((r) => {
    const quote = prices.get(r.ticker);
    const currentPrice = quote?.price ?? null;
    const nativeCurrency = quote?.currency ?? r.currency;
    const fxRate = nativeCurrency ? (fxRates.get(nativeCurrency) ?? null) : null;
    const performancePct = currentPrice
      ? ((currentPrice - r.entry_price) / r.entry_price) * 100
      : null;
    const investedValue = r.quantity == null
      ? null
      : calculateConvertedAmount({
          nativeAmount: r.entry_price * r.quantity,
          nativeCurrency,
          fxRate,
          displayCurrency,
        });
    const currentValue = r.quantity == null
      ? null
      : calculateConvertedAmount({
          nativeAmount: (currentPrice ?? r.entry_price) * r.quantity,
          nativeCurrency,
          fxRate,
          displayCurrency,
        });
    const performanceValue =
      currentPrice != null && investedValue != null && currentValue != null
        ? currentValue - investedValue
        : null;

    return {
      id: r.id,
      ticker: r.ticker,
      name: r.name ?? quote?.name ?? null,
      isin: r.isin,
      currency: nativeCurrency,
      asset_category: classifyAsset(quote?.quoteType, r.ticker),
      entry_price: r.entry_price,
      quantity: r.quantity,
      entry_date: r.entry_date,
      current_price: currentPrice,
      performance_pct: performancePct,
      performance_value: performanceValue,
      invested_value: investedValue,
      current_value: currentValue,
      portfolio_weight: null,
      orders: ordersByPosition.get(r.id) ?? [],
    };
  });

  const totalValue = positions.reduce((sum, position) => sum + (position.current_value ?? 0), 0);
  return positions.map((position) => ({
    ...position,
    portfolio_weight:
      position.current_value != null && totalValue > 0
        ? (position.current_value / totalValue) * 100
        : null,
  }));
}

export async function getPositions(
  userId: string,
  displayCurrency = "EUR",
): Promise<PositionView[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Contact data (owner !== the signed-in viewer) never comes from the raw
  // `positions` table any more — RLS closed that path for non-owners (see
  // 0021_restrict_contact_read_access.sql) because it used to hand out
  // full quantity/entry_price to any accepted contact regardless of
  // `show_amounts`. get_contact_position_metrics() enforces the same
  // accepted-contact check at the database layer and additionally gates
  // the raw numbers on the owner's `show_amounts` preference server-side.
  if (user?.id !== userId) {
    return getContactPositions(supabase, userId, displayCurrency);
  }

  const [{ data: rows }, { data: transactions }] = await Promise.all([
    supabase
      .from("positions")
      .select("id, ticker, name, isin, currency, entry_price, quantity, entry_date")
      .eq("user_id", userId)
      // Fully sold positions (quantity 0) stay in the DB so their orders keep
      // feeding the portfolio history chart, but are hidden from every list.
      .or("quantity.is.null,quantity.gt.0")
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select("id, position_id, price, quantity, trade_date, currency, kind")
      .eq("user_id", userId)
      .order("trade_date", { ascending: false }),
  ]);

  if (!rows || rows.length === 0) return [];

  const prices = await getPrices(rows.map((r) => r.ticker));
  const currencies = rows.map((row) => prices.get(row.ticker)?.currency ?? row.currency ?? "");
  const fxRates = await getFxRates(currencies, displayCurrency);
  const ordersByPosition = new Map<string, TransactionView[]>();
  for (const transaction of transactions ?? []) {
    if (!transaction.position_id) continue;
    const orders = ordersByPosition.get(transaction.position_id) ?? [];
    orders.push({
      id: transaction.id,
      price: transaction.price,
      quantity: transaction.quantity,
      trade_date: transaction.trade_date,
      currency: transaction.currency,
      kind: transaction.kind,
    });
    ordersByPosition.set(transaction.position_id, orders);
  }
  return computePositions(rows, prices, fxRates, displayCurrency, ordersByPosition);
}

/**
 * Contact-side position list: routes through the `get_contact_position_metrics`
 * SECURITY DEFINER RPC (see 0021_restrict_contact_read_access.sql) instead of
 * `.from("positions")`, since RLS no longer lets a non-owner SELECT that
 * table directly. Two round trips: the first discovers which tickers the
 * owner holds (needed to fetch live prices), the second asks the RPC to
 * compute performance_pct/portfolio_weight from those prices — the RPC
 * never returns quantity/entry_price unless the owner's `show_amounts` is
 * on, so a hidden position never leaves Postgres with its raw numbers.
 */
async function getContactPositions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  displayCurrency: string,
): Promise<PositionView[]> {
  const { data: discovery } = await supabase.rpc("get_contact_position_metrics", {
    p_owner: ownerId,
  });
  if (!discovery || discovery.length === 0) return [];

  const prices = await getPrices(discovery.map((r) => r.ticker));
  const priceMap: Record<string, number> = {};
  for (const [ticker, quote] of prices) {
    if (quote?.price != null) priceMap[ticker] = quote.price;
  }

  const { data: rows } = await supabase.rpc("get_contact_position_metrics", {
    p_owner: ownerId,
    p_prices: priceMap,
  });
  if (!rows || rows.length === 0) return [];

  const currencies = rows.map((row) => prices.get(row.ticker)?.currency ?? row.currency ?? "");
  const fxRates = await getFxRates(currencies, displayCurrency);

  return rows.map((r) => {
    const quote = prices.get(r.ticker);
    const currentPrice = quote?.price ?? null;
    const nativeCurrency = quote?.currency ?? r.currency;
    const fxRate = nativeCurrency ? (fxRates.get(nativeCurrency) ?? null) : null;
    const hasAmounts = r.entry_price != null && r.quantity != null;
    const investedValue = hasAmounts
      ? calculateConvertedAmount({
          nativeAmount: r.entry_price! * r.quantity!,
          nativeCurrency,
          fxRate,
          displayCurrency,
        })
      : null;
    const currentValue = hasAmounts
      ? calculateConvertedAmount({
          nativeAmount: (currentPrice ?? r.entry_price!) * r.quantity!,
          nativeCurrency,
          fxRate,
          displayCurrency,
        })
      : null;
    const performanceValue =
      currentPrice != null && investedValue != null && currentValue != null
        ? currentValue - investedValue
        : null;

    return {
      id: r.id,
      ticker: r.ticker,
      name: r.name ?? quote?.name ?? null,
      isin: r.isin,
      currency: nativeCurrency,
      asset_category: classifyAsset(quote?.quoteType, r.ticker),
      entry_price: r.entry_price,
      quantity: r.quantity,
      entry_date: r.entry_date,
      current_price: currentPrice,
      // Always the RPC's own calculation — it has access to the real
      // quantity/entry_price server-side even when they're hidden from us.
      performance_pct: r.performance_pct,
      performance_value: performanceValue,
      invested_value: investedValue,
      current_value: currentValue,
      portfolio_weight: r.portfolio_weight,
      // Per-order history isn't exposed to contacts (same trust boundary as
      // quantity); the position detail dialog degrades to "chart only".
      orders: [],
    };
  });
}

export async function getWatchlist(userId: string): Promise<WatchlistView[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Same RLS boundary as positions (see 0021_restrict_contact_read_access.sql):
  // a non-owner can no longer SELECT `watchlist` directly, only via the
  // get_contacts_watchlist RPC, which applies the identical
  // is_accepted_contact check. Unlike positions, entry_price here is an
  // intentionally shared target price (not gated by show_amounts anywhere
  // in the app), so the RPC returns the same columns as the direct query.
  type WatchlistRow = {
    id: string;
    ticker: string;
    name: string | null;
    isin: string | null;
    currency: string | null;
    entry_price: number | null;
    note: string | null;
  };

  let rows: WatchlistRow[] | null;
  if (user?.id === userId) {
    const { data } = await supabase
      .from("watchlist")
      .select("id, ticker, name, isin, currency, entry_price, note")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    rows = data;
  } else {
    const { data } = await supabase.rpc("get_contacts_watchlist", { p_owner_ids: [userId] });
    rows = (data ?? []).map((r: WatchlistRow & { user_id: string }) => ({
      id: r.id,
      ticker: r.ticker,
      name: r.name,
      isin: r.isin,
      currency: r.currency,
      entry_price: r.entry_price,
      note: r.note,
    }));
  }

  if (!rows || rows.length === 0) return [];

  const [prices, endorsements] = await Promise.all([
    getPrices(rows.map((r) => r.ticker)),
    getWatchlistEndorsements(supabase, rows.map((r) => r.id)),
  ]);

  return rows.map((r) => {
    const quote = prices.get(r.ticker);
    const currentPrice = quote?.price ?? null;
    const { gapPct, isBuyZone } = calculateWatchlistGap(currentPrice, r.entry_price);
    const endorsement = endorsements.get(r.id) ?? { count: null, endorsedByViewer: false };
    return {
      id: r.id,
      ticker: r.ticker,
      name: r.name ?? quote?.name ?? null,
      isin: r.isin,
      currency: quote?.currency ?? r.currency,
      entry_price: r.entry_price,
      current_price: currentPrice,
      performance_pct: gapPct,
      is_buy_zone: isBuyZone,
      note: r.note ?? null,
      endorsement_count: endorsement.count,
      endorsed_by_viewer: endorsement.endorsedByViewer,
    };
  });
}

/**
 * Loads, for each given watchlist row, whether the current viewer has
 * already endorsed it ("Je partage cet avis") and — only if so, or if they
 * own the row — the total endorsement count.
 *
 * The "own endorsement" lookup is a plain `select` on
 * `watchlist_endorsements`; RLS restricts that table to the caller's own
 * rows only (see 0022_watchlist_notes_endorsements.sql), so this can never
 * leak anyone else's like. The total itself only ever comes from the
 * `get_watchlist_endorsement_count` RPC, which enforces the
 * anti-herd-effect rule server-side (returns null until the viewer has
 * endorsed that exact row, or is its owner).
 */
async function getWatchlistEndorsements(
  supabase: Awaited<ReturnType<typeof createClient>>,
  watchlistIds: string[],
): Promise<Map<string, { count: number | null; endorsedByViewer: boolean }>> {
  const result = new Map<string, { count: number | null; endorsedByViewer: boolean }>();
  if (watchlistIds.length === 0) return result;

  const [{ data: ownRows }, counts] = await Promise.all([
    supabase.from("watchlist_endorsements").select("watchlist_id").in("watchlist_id", watchlistIds),
    Promise.all(
      watchlistIds.map((id) => supabase.rpc("get_watchlist_endorsement_count", { p_watchlist_id: id })),
    ),
  ]);

  const endorsedIds = new Set((ownRows ?? []).map((row: { watchlist_id: string }) => row.watchlist_id));

  watchlistIds.forEach((id, index) => {
    result.set(id, {
      count: counts[index]?.data ?? null,
      endorsedByViewer: endorsedIds.has(id),
    });
  });

  return result;
}

export type CircleWatchlist = {
  id: string;
  username: string;
  isSelf: boolean;
  items: WatchlistView[];
};

export async function getCircleWatchlists(
  self: { id: string; username: string },
): Promise<CircleWatchlist[]> {
  const supabase = await createClient();
  const { data: relations } = await supabase.from("members")
    .select("contact_id")
    .eq("user_id", self.id)
    .eq("status", "accepted");
  const members = [
    { id: self.id, username: self.username, isSelf: true },
    ...(relations ?? []).map((relation) => ({ id: relation.contact_id, username: "", isSelf: false })),
  ];
  const ids = members.map((member) => member.id);
  if (!ids.length) return [];

  const [{ data: profiles }, { data: rows }] = await Promise.all([
    supabase.from("profiles").select("id, username").in("id", ids),
    // Routed through get_contacts_watchlist (0021_restrict_contact_read_access.sql)
    // — same columns/trust check as the removed blanket RLS policy.
    supabase.rpc("get_contacts_watchlist", { p_owner_ids: ids }),
  ]);
  const usernameById = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]));
  const prices = await getPrices((rows ?? []).map((row) => row.ticker));
  const grouped = new Map<string, WatchlistView[]>();
  for (const row of rows ?? []) {
    const quote = prices.get(row.ticker);
    const { gapPct, isBuyZone } = calculateWatchlistGap(quote?.price ?? null, row.entry_price);
    const items = grouped.get(row.user_id) ?? [];
    items.push({
      id: row.id,
      ticker: row.ticker,
      name: row.name ?? quote?.name ?? null,
      isin: row.isin,
      currency: quote?.currency ?? row.currency,
      entry_price: row.entry_price,
      current_price: quote?.price ?? null,
      performance_pct: gapPct,
      is_buy_zone: isBuyZone,
      // Not used by the anonymous circle-wide ranking this feeds
      // (rankCircleBuyZones only reads ticker/currency/entry_price/
      // current_price) — left inert here, the real values come from
      // getWatchlist() on the per-member watchlist page/tab instead.
      note: row.note ?? null,
      endorsement_count: null,
      endorsed_by_viewer: false,
    });
    grouped.set(row.user_id, items);
  }
  return members.map((member) => ({
    ...member,
    username: member.isSelf ? self.username : usernameById.get(member.id) ?? "Contact",
    items: grouped.get(member.id) ?? [],
  }));
}

export async function getCircleBuyZoneRanking(userIds: string[]): Promise<BuyZoneRankingItem[]> {
  const uniqueUserIds = Array.from(new Set(userIds));
  if (uniqueUserIds.length === 0) return [];

  const supabase = await createClient();
  // Routed through get_contacts_watchlist (0021_restrict_contact_read_access.sql).
  const { data: rows } = await supabase.rpc("get_contacts_watchlist", {
    p_owner_ids: uniqueUserIds,
  });
  if (!rows || rows.length === 0) return [];

  const { data: profiles } = await supabase.from("profiles").select("id, username").in("id", uniqueUserIds);
  const usernameById = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]));
  const prices = await getPrices(rows.map((row) => row.ticker));
  return rankCircleBuyZones(rows.map((row) => {
    const quote = prices.get(row.ticker);
    return {
      userId: row.user_id,
      username: usernameById.get(row.user_id) ?? "Contact",
      ticker: row.ticker,
      name: row.name ?? quote?.name ?? null,
      currency: quote?.currency ?? row.currency,
      targetPrice: row.entry_price,
      currentPrice: quote?.price ?? null,
    };
  }));
}

export type ContactSummary = {
  memberId: string;
  id: string;
  username: string;
  show_amounts?: boolean;
  currency: string;
};

export type PendingInvite = {
  memberId: string;
  id: string;
  username: string;
};

export async function getContacts(userId: string) {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("members")
    .select(
      "id, user_id, contact_id, status, profiles_contact:contact_id(id, username, show_amounts, currency), profiles_user:user_id(id, username, show_amounts, currency)",
    )
    .or(`user_id.eq.${userId},contact_id.eq.${userId}`);

  const accepted: ContactSummary[] = [];
  const sent: PendingInvite[] = [];
  const received: PendingInvite[] = [];

  for (const row of rows ?? []) {
    const isMine = row.user_id === userId;
    const other = isMine ? row.profiles_contact : row.profiles_user;
    if (!other) continue;

    if (row.status === "accepted" && isMine) {
      accepted.push({
        memberId: row.id,
        id: other.id,
        username: other.username,
        show_amounts: other.show_amounts,
        currency: other.currency,
      });
    } else if (row.status === "invited" && isMine) {
      sent.push({ memberId: row.id, id: other.id, username: other.username });
    } else if (row.status === "invited" && !isMine) {
      received.push({ memberId: row.id, id: other.id, username: other.username });
    }
  }

  return { accepted, sent, received };
}

export type CircleMemberStat = {
  id: string;
  username: string;
  currency: string;
  isSelf: boolean;
  showAmounts: boolean;
  totalValue: number | null;
  overallPerf: number | null;
  positionCount: number;
  positions: PositionView[];
  sparkline: number[];
};

export type ContactHolding = {
  ticker: string; name: string | null; isin: string | null; currency: string | null;
  currentPrice: number | null; averageTarget: number | null; watchlistCount: number;
  holders: Array<{ id: string; username: string }>;
  targets: Array<{ id: string; username: string; price: number; isSelf: boolean }>;
};

// Same crypto-ticker shape as instrument-logo.tsx (BTC-USD, BTC-EUR, BTC-USDT...):
// used to merge one asset quoted in several currencies into a single row.
const cryptoBase = (ticker: string): string | null => /^(.+)-(USD|EUR|USDT)$/i.exec(ticker)?.[1]?.toUpperCase() ?? null;

export async function getContactHoldings(
  contacts: CircleMemberStat[],
  circleMemberIds: string[],
): Promise<ContactHolding[]> {
  const circleIds = new Set(circleMemberIds);
  const held = new Map<string, ContactHolding>();
  const acceptedContacts = contacts.filter((member) => !member.isSelf && circleIds.has(member.id));
  const usernameById = new Map(contacts.filter((member) => circleIds.has(member.id)).map((member) => [member.id, member.username]));
  for (const contact of acceptedContacts) {
    for (const position of contact.positions) {
      // Group by ticker (isin is inconsistently populated — see commit history),
      // or by crypto base symbol so e.g. BTC-USD and BTC-EUR share one row.
      const key = cryptoBase(position.ticker) ?? position.ticker;
      const row = held.get(key) ?? {
        ticker: position.ticker, name: position.name, isin: position.isin,
        currency: position.currency, currentPrice: position.current_price,
        averageTarget: null, watchlistCount: 0, holders: [], targets: [],
      };
      if (!row.isin && position.isin) row.isin = position.isin;
      // Prefer the USD quote as the row's displayed price for merged crypto bases.
      if (cryptoBase(position.ticker) && position.currency === "USD" && row.currency !== "USD") {
        row.ticker = position.ticker; row.currency = position.currency; row.currentPrice = position.current_price;
      }
      if (!row.holders.some((holder) => holder.id === contact.id)) {
        row.holders.push({ id: contact.id, username: contact.username });
      }
      held.set(key, row);
    }
  }
  if (!held.size) return [];

  const supabase = await createClient();
  // Routed through get_contacts_watchlist (0021_restrict_contact_read_access.sql).
  const { data: targets } = await supabase.rpc("get_contacts_watchlist", {
    p_owner_ids: Array.from(circleIds),
  });
  const watcherMap = new Map<string, Set<string>>();
  const targetMap = new Map<string, Map<string, number>>();
  for (const target of targets ?? []) {
    for (const key of [target.ticker, target.isin].filter((value): value is string => Boolean(value))) {
      const watchers = watcherMap.get(key) ?? new Set<string>();
      watchers.add(target.user_id);
      watcherMap.set(key, watchers);
      if (target.entry_price != null) {
        const byUser = targetMap.get(key) ?? new Map<string, number>();
        byUser.set(target.user_id, target.entry_price);
        targetMap.set(key, byUser);
      }
    }
  }
  for (const row of held.values()) {
    const keys = [row.isin, row.ticker].filter((value): value is string => Boolean(value));
    const watchers = new Set(keys.flatMap((key) => Array.from(watcherMap.get(key) ?? [])));
    const values = new Map<string, number>();
    for (const key of keys) {
      for (const [userId, price] of targetMap.get(key) ?? []) values.set(userId, price);
    }
    row.watchlistCount = watchers.size;
    row.targets = Array.from(values, ([id, price]) => ({
      id,
      username: usernameById.get(id) ?? "Contact",
      price,
      isSelf: contacts.find((member) => member.id === id)?.isSelf ?? false,
    }))
      .sort((a, b) => a.username.localeCompare(b.username));
    row.averageTarget = values.size
      ? Array.from(values.values()).reduce((sum, value) => sum + value, 0) / values.size
      : null;
  }
  return Array.from(held.values()).sort((a, b) => b.holders.length - a.holders.length || a.ticker.localeCompare(b.ticker));
}

/**
 * Circle-wide overview for the dashboard: self + every accepted contact,
 * each with their positions valued in a single shared `displayCurrency`
 * (the viewer's currency) so totals/allocations can be aggregated across
 * members without mixing currencies. One `getPositions` call per member
 * (already internally batches price + FX lookups).
 *
 * `totalValue` is nulled out here (not just in the UI) whenever the member
 * has `show_amounts` disabled — the caller is always the viewer, never the
 * member themselves, so this is a hard privacy gate at the data layer, same
 * as `getContactPortfolio`/`PositionsTable` do for individual positions.
 * The viewer's own entry (`isSelf`) always keeps its real value. Overall
 * performance % stays visible for everyone, per the existing app-wide
 * convention.
 */
export async function getCircleMemberStats(
  self: { id: string; username: string; currency: string },
  contacts: ContactSummary[],
  displayCurrency: string,
  range: HistoryRange = "1M",
): Promise<CircleMemberStat[]> {
  const members = [
    { id: self.id, username: self.username, currency: self.currency, isSelf: true, showAmounts: true },
    ...contacts.map((c) => ({
      id: c.id,
      username: c.username,
      currency: c.currency,
      isSelf: false,
      showAmounts: c.show_amounts ?? false,
    })),
  ];

  return Promise.all(
    members.map(async (m) => {
      const [positions, history] = await Promise.all([
        getPositions(m.id, displayCurrency),
        getPortfolioHistory(m.id, displayCurrency, range).catch(() => ({ points: [] as { value: number; performancePct: number }[], periodPerformancePct: null as number | null })),
      ]);
      const overallPerf = history.periodPerformancePct;
      const totalValue = m.showAmounts
        ? positions.reduce((sum, p) => sum + (p.current_value ?? 0), 0)
        : null;
      const sparkline = history.points.map((p) => p.performancePct);
      const visiblePositions = m.isSelf || m.showAmounts ? positions : positions.map((position) => ({
        ...position,
        quantity: null,
        current_value: null,
        invested_value: null,
        performance_value: null,
        orders: position.orders.map((order) => ({ ...order, quantity: null })),
      }));
      return {
        id: m.id,
        username: m.username,
        currency: m.currency,
        isSelf: m.isSelf,
        showAmounts: m.showAmounts,
        totalValue,
        overallPerf,
        positionCount: positions.length,
        positions: visiblePositions,
        sparkline,
      };
    }),
  );
}

export async function getContactPortfolio(contactId: string) {
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, show_amounts, currency")
    .eq("id", contactId)
    .single();

  if (!profile) return null;

  const [rawPositions, watchlist] = await Promise.all([
    getPositions(contactId, profile.currency),
    getWatchlist(contactId),
  ]);
  const positions = profile.show_amounts ? rawPositions : rawPositions.map((position) => ({
    ...position,
    quantity: null,
    current_value: null,
    invested_value: null,
    performance_value: null,
    orders: position.orders.map((order) => ({ ...order, quantity: null })),
  }));
  return { profile, positions, watchlist };
}

export type TransactionFeedItem = {
  id: string;
  memberId: string;
  username: string;
  ticker: string;
  name: string | null;
  // Price is intentionally visible for every row the caller can see (own +
  // accepted contacts) — confirmed product decision 05/10. Quantity is the
  // only confidential field here and is never exposed by this RPC.
  price: number;
  currency: string | null;
  kind: string;
  trade_date: string;
  created_at: string;
};

/**
 * Home feed: latest buys/sells across the caller + their accepted
 * contacts, via the `get_circle_transaction_feed` SECURITY DEFINER RPC
 * (see 0021_restrict_contact_read_access.sql). RLS no longer lets a
 * non-owner SELECT `transactions` directly (it used to also expose
 * `quantity`, never meant to be contact-readable), so this always goes
 * through the RPC, which keeps the self + accepted-contacts scoping.
 * `price` is intentionally returned for every visible row (confirmed
 * product decision 05/10); only `quantity` is withheld.
 */
export async function getTransactionFeed(limit = 20): Promise<TransactionFeedItem[]> {
  const supabase = await createClient();
  const { data: rows } = await supabase.rpc("get_circle_transaction_feed", { p_limit: limit });

  if (!rows) return [];

  return rows.map((r) => ({
    id: r.id,
    memberId: r.user_id,
    username: r.username ?? "?",
    ticker: r.ticker,
    name: r.name,
    price: r.price,
    currency: r.currency,
    kind: r.kind,
    trade_date: r.trade_date,
    created_at: r.created_at,
  }));
}

export type AdviceResponseValue = "hold" | "strengthen" | "sell_partial" | "sell_all";

export type SentAdviceRequest = {
  id: string;
  ticker: string;
  createdAt: string;
  recipients: Array<{
    id: string;
    recipientId: string;
    username: string;
    status: "pending" | "responded";
    response: AdviceResponseValue | null;
    responseNote: string | null;
    respondedAt: string | null;
  }>;
};

/**
 * "Mes demandes d'avis" (requester side): every advice request the caller
 * created, with every recipient's status/response. RLS lets the requester
 * read all recipient rows of their own requests (see
 * 0024_advice_requests.sql) — nothing extra to gate here, unlike the
 * recipient-side read below.
 */
export async function getSentAdviceRequests(userId: string): Promise<SentAdviceRequest[]> {
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("advice_requests")
    .select(
      "id, ticker, created_at, advice_request_recipients(id, recipient_id, status, response, response_note, responded_at, profiles:recipient_id(username))",
    )
    .eq("requester_id", userId)
    .order("created_at", { ascending: false });

  type Row = {
    id: string;
    ticker: string;
    created_at: string;
    advice_request_recipients: Array<{
      id: string;
      recipient_id: string;
      status: string;
      response: string | null;
      response_note: string | null;
      responded_at: string | null;
      profiles: { username: string } | null;
    }>;
  };

  return ((rows ?? []) as unknown as Row[]).map((row) => ({
    id: row.id,
    ticker: row.ticker,
    createdAt: row.created_at,
    recipients: row.advice_request_recipients.map((recipient) => ({
      id: recipient.id,
      recipientId: recipient.recipient_id,
      username: recipient.profiles?.username ?? "Contact",
      status: recipient.status as "pending" | "responded",
      response: recipient.response as AdviceResponseValue | null,
      responseNote: recipient.response_note,
      respondedAt: recipient.responded_at,
    })),
  }));
}

export type ReceivedAdviceRequest = {
  id: string;
  ticker: string;
  createdAt: string;
  requesterId: string;
  requesterUsername: string;
  status: "pending" | "responded";
  response: AdviceResponseValue | null;
  responseNote: string | null;
  respondedAt: string | null;
  position: PositionView | null;
};

/**
 * Recipient-side read for /avis/[requestId]. Starts from the recipient's
 * OWN `advice_request_recipients` row (RLS: `recipient_id = auth.uid()`,
 * see 0024_advice_requests.sql) — this is what guarantees a viewer can
 * never load someone else's request/response by guessing an id: if the
 * row isn't theirs, this query returns nothing and the caller renders a
 * 404, exactly like `getContactPortfolio`'s non-contact case.
 *
 * Position metrics reuse the exact same trust boundary as the rest of the
 * app (get_contact_position_metrics via getPositions) — no duplicated
 * logic, no new way to read a contact's position.
 */
export async function getReceivedAdviceRequest(
  requestId: string,
  viewerId: string,
  viewerCurrency: string,
): Promise<ReceivedAdviceRequest | null> {
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("advice_request_recipients")
    .select(
      "status, response, response_note, responded_at, advice_requests(id, ticker, created_at, requester_id, position_id)",
    )
    .eq("request_id", requestId)
    .eq("recipient_id", viewerId)
    .maybeSingle();

  type Row = {
    status: string;
    response: string | null;
    response_note: string | null;
    responded_at: string | null;
    advice_requests: {
      id: string;
      ticker: string;
      created_at: string;
      requester_id: string;
      position_id: string;
    } | null;
  };
  const typed = row as unknown as Row | null;
  if (!typed || !typed.advice_requests) return null;
  const request = typed.advice_requests;

  const { data: requesterProfile } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", request.requester_id)
    .maybeSingle();

  const positions = await getPositions(request.requester_id, viewerCurrency);
  const position = positions.find((p) => p.id === request.position_id) ?? null;

  return {
    id: request.id,
    ticker: request.ticker,
    createdAt: request.created_at,
    requesterId: request.requester_id,
    requesterUsername: requesterProfile?.username ?? "Un contact",
    status: typed.status as "pending" | "responded",
    response: typed.response as AdviceResponseValue | null,
    responseNote: typed.response_note,
    respondedAt: typed.responded_at,
    position,
  };
}

export type ReceivedAdviceRequestSummary = {
  id: string;
  ticker: string;
  createdAt: string;
  requesterUsername: string;
  status: "pending" | "responded";
  response: AdviceResponseValue | null;
  responseNote: string | null;
};

/**
 * "Avis demandés" (recipient side, list): every advice request addressed to
 * the caller, most recent first. Same RLS trust boundary as
 * getReceivedAdviceRequest (`recipient_id = auth.uid()` on
 * advice_request_recipients) — the filter below is for clarity, RLS already
 * guarantees only the caller's own rows come back.
 */
export async function getReceivedAdviceRequests(userId: string): Promise<ReceivedAdviceRequestSummary[]> {
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("advice_request_recipients")
    .select(
      "status, response, response_note, advice_requests(id, ticker, created_at, requester_id, profiles:requester_id(username))",
    )
    .eq("recipient_id", userId)
    .order("created_at", { referencedTable: "advice_requests", ascending: false });

  type Row = {
    status: string;
    response: string | null;
    response_note: string | null;
    advice_requests: {
      id: string;
      ticker: string;
      created_at: string;
      profiles: { username: string } | null;
    } | null;
  };

  return ((rows ?? []) as unknown as Row[])
    .filter((row) => row.advice_requests)
    .map((row) => ({
      id: row.advice_requests!.id,
      ticker: row.advice_requests!.ticker,
      createdAt: row.advice_requests!.created_at,
      requesterUsername: row.advice_requests!.profiles?.username ?? "Un contact",
      status: row.status as "pending" | "responded",
      response: row.response as AdviceResponseValue | null,
      responseNote: row.response_note,
    }));
}

/** Caller's active invite token (created on first call), or null on error. */
export async function getMyInviteToken(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_invite_link");
  if (error || !data) return null;
  return data;
}

export async function getPendingInviteCount(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_pending_invite_count");
  if (error || data == null) return 0;
  return Number(data);
}
