/**
 * Minimal shape needed to group feed rows — kept structural so this module
 * stays pure (no server/Supabase imports) and testable with node:test.
 */
export type FeedRow = {
  id: string;
  username: string;
  trade_date: string;
  memberId?: string;
};

export type FeedGroup<T extends FeedRow> = {
  /** Stable key: first item's id (unique across groups). */
  key: string;
  username: string;
  trade_date: string;
  items: T[];
};

/**
 * Groups *consecutive* feed rows sharing the same member and trade date, so
 * the UI shows one header (avatar + name + date) followed by compact lines.
 * Order is preserved; non-adjacent rows for the same (member, day) stay in
 * separate groups so the feed remains chronological.
 */
export function groupTransactionFeed<T extends FeedRow>(rows: readonly T[]): FeedGroup<T>[] {
  const groups: FeedGroup<T>[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    const sameMember = last && last.items[0].memberId && row.memberId
      ? last.items[0].memberId === row.memberId
      : last?.username === row.username;
    if (last && sameMember && last.trade_date === row.trade_date) {
      last.items.push(row);
    } else {
      groups.push({ key: row.id, username: row.username, trade_date: row.trade_date, items: [row] });
    }
  }
  return groups;
}
