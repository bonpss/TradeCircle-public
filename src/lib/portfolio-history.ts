import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getPriceHistory } from "@/lib/prices";
import { getFxRates, getHistoricalFxRates } from "@/lib/fx";
import { convertCurrency } from "@/lib/currency";
import {
  DEFAULT_PORTFOLIO_BENCHMARK,
  getPortfolioBenchmark,
  type PortfolioBenchmarkId,
} from "@/lib/portfolio-benchmarks";
import {
  aggregatePerformanceHistories,
  calculateTimeWeightedPerformance,
  collapseHistoryToDaily,
  getHistoryStartTimestamp,
  normalizePerformanceSeries,
  selectOneDayDisplayWindow,
  type HistoryRange,
} from "@/lib/history-core";

type Position = {
  id: string;
  ticker: string;
  currency: string | null;
  quantity: number | null;
  entry_date: string;
};

type Transaction = {
  position_id: string | null;
  ticker: string;
  currency: string | null;
  quantity: number | null;
  price: number;
  kind: string;
  trade_date: string;
};

export async function getPortfolioHistory(
  ownerId: string,
  displayCurrency: string,
  range: HistoryRange,
  benchmarkId: PortfolioBenchmarkId = DEFAULT_PORTFOLIO_BENCHMARK,
  dayStartTimestamp: number | null = null,
) {
  const selectedBenchmark = getPortfolioBenchmark(benchmarkId);
  const supabase = await createClient();
  const [{ data: positions }, { data: transactions }] = await Promise.all([
    supabase.rpc("get_positions_for_history", { p_owner_id: ownerId }),
    supabase.rpc("get_transactions_for_history", { p_owner_id: ownerId }),
  ]);
  const rows = (positions ?? []) as Position[];
  const txRows = (transactions ?? []) as Transaction[];
  if (rows.length === 0) {
    return { points: [], periodPerformancePct: null, benchmarkPoints: [], benchmarkLabel: selectedBenchmark.label, startTimestamp: null };
  }

  const activePositionIds = new Set(rows.map((position) => position.id));
  const portfolioTransactions = txRows.filter(
    (transaction) => transaction.position_id && activePositionIds.has(transaction.position_id),
  );
  const firstTransactionDate = [
    ...portfolioTransactions.map((transaction) => transaction.trade_date),
    ...rows.map((position) => position.entry_date),
  ].sort()[0];
  const firstTransactionTimestamp = firstTransactionDate
    ? Date.parse(`${firstTransactionDate}T00:00:00Z`)
    : null;
  const requestedStartTimestamp = range === "1D" && dayStartTimestamp != null
    ? dayStartTimestamp
    : getHistoryStartTimestamp(range, Date.now(), firstTransactionTimestamp);
  const fetchRange: HistoryRange = range;

  const [rawHistories, initialBenchmarkHistory] = await Promise.all([
    Promise.all(rows.map((row) => getPriceHistory(row.ticker, fetchRange, requestedStartTimestamp))),
    getPriceHistory(selectedBenchmark.ticker, fetchRange, requestedStartTimestamp),
  ]);
  let rawBenchmarkHistory = initialBenchmarkHistory;
  let benchmarkIsPriceProxy = false;
  if (selectedBenchmark.id === "cac40gr" && (!rawBenchmarkHistory || rawBenchmarkHistory.points.length < 2)) {
    let priceIndex = await getPriceHistory("^FCHI", fetchRange, requestedStartTimestamp);
    if (range === "1D" && (!priceIndex || priceIndex.points.length < 2)) {
      const recentSession = await getPriceHistory("^FCHI", "1W");
      if (recentSession) {
        priceIndex = {
          ...recentSession,
          points: selectOneDayDisplayWindow(
            recentSession.points,
            requestedStartTimestamp ?? Date.now() - 24 * 60 * 60 * 1000,
          ),
        };
      }
    }
    if (priceIndex && priceIndex.points.length >= 2) {
      rawBenchmarkHistory = priceIndex;
      benchmarkIsPriceProxy = true;
    }
  }

  const histories = rawHistories.map((history) => history && range !== "1D"
    ? { ...history, points: collapseHistoryToDaily(history.points) }
    : history);
  const benchmarkHistory = rawBenchmarkHistory && range !== "1D"
    ? { ...rawBenchmarkHistory, points: collapseHistoryToDaily(rawBenchmarkHistory.points) }
    : rawBenchmarkHistory;
  const benchmarkLabel = benchmarkIsPriceProxy
    ? "CAC 40 (prix, hors dividendes)"
    : selectedBenchmark.label;
  const currencies = rows.map((row, index) => histories[index]?.currency ?? row.currency ?? "");
  const benchmarkCurrency = benchmarkHistory?.currency ?? null;
  const fxRates = await getFxRates(
    [...currencies, benchmarkCurrency ?? ""],
    displayCurrency,
  );
  const timestamps = Array.from(new Set(
    histories.flatMap((history) => history?.points
      .filter((point) => requestedStartTimestamp == null || point.timestamp >= requestedStartTimestamp)
      .map((point) => point.timestamp) ?? []),
  )).sort((a, b) => a - b);
  const effectiveStartTimestamp = requestedStartTimestamp;
  if (timestamps.length === 0) {
    return {
      points: [],
      periodPerformancePct: null,
      benchmarkPoints: [],
      benchmarkLabel,
      startTimestamp: effectiveStartTimestamp,
    };
  }
  const startDate = new Date(timestamps[0]).toISOString().slice(0, 10);
  const endDate = new Date(timestamps.at(-1)!).toISOString().slice(0, 10);
  const uniqueCurrencies = Array.from(new Set([
    ...currencies.filter(Boolean),
    ...(benchmarkCurrency ? [benchmarkCurrency] : []),
  ]));
  const historicalRateEntries = await Promise.all(uniqueCurrencies.map(async (currency) => [
    currency,
    await getHistoricalFxRates(currency, displayCurrency, startDate, endDate),
  ] as const));
  const historicalRates = new Map(historicalRateEntries);

  const rateAt = (currency: string, date: string) => {
    const series = historicalRates.get(currency);
    if (series) {
      const dates = Array.from(series.keys()).filter((candidate) => candidate <= date).sort();
      const rate = dates.length ? series.get(dates.at(-1)!) : null;
      if (rate != null) return rate;
    }
    return fxRates.get(currency) ?? null;
  };

  const quantityAt = (position: Position, timestamp: number) => {
    const tickerTransactions = portfolioTransactions.filter(
      (transaction) => transaction.position_id === position.id && transaction.quantity != null,
    );
    const signedTotal = tickerTransactions.reduce(
      (sum, tx) => sum + (tx.kind === "sell" ? -(tx.quantity ?? 0) : (tx.quantity ?? 0)), 0,
    );
    const baseline = Math.max((position.quantity ?? 0) - signedTotal, 0);
    const date = new Date(timestamp).toISOString().slice(0, 10);
    if (date < position.entry_date) return 0;
    return baseline + tickerTransactions
      .filter((tx) => tx.trade_date <= date)
      .reduce((sum, tx) => sum + (tx.kind === "sell" ? -(tx.quantity ?? 0) : (tx.quantity ?? 0)), 0);
  };

  const latestAt = (index: number, timestamp: number) => {
    const points = histories[index]?.points ?? [];
    for (let i = points.length - 1; i >= 0; i--) {
      const point = points[i];
      if (range === "1D" && requestedStartTimestamp != null && point.timestamp < requestedStartTimestamp) {
        continue;
      }
      if (point.timestamp <= timestamp) return point.value;
    }
    // No observation yet today for this specific ticker (its market hasn't
    // opened — e.g. a US stock before 15:30 CEST) but the requested instant
    // is still within today: value it at yesterday's close rather than
    // invalidating the whole portfolio total for every other, already
    // trading position.
    if (range === "1D" && requestedStartTimestamp != null && timestamp >= requestedStartTimestamp) {
      return histories[index]?.priorClose ?? null;
    }
    return null;
  };

  const values = timestamps.flatMap((timestamp) => {
    let total = 0;
    let hasValue = false;
    let isIncomplete = false;
    rows.forEach((position, index) => {
      const quantity = quantityAt(position, timestamp);
      const price = latestAt(index, timestamp);
      const currency = histories[index]?.currency ?? position.currency;
      const date = new Date(timestamp).toISOString().slice(0, 10);
      const rate = currency ? rateAt(currency, date) : null;
      if (quantity > 0 && price != null && currency && rate != null) {
        total += convertCurrency(price * quantity, currency, displayCurrency, rate);
        hasValue = true;
      } else if (quantity > 0) {
        isIncomplete = true;
      }
    });
    return hasValue && !isIncomplete ? [{ timestamp, value: total }] : [];
  });

  const cashFlows = portfolioTransactions.flatMap((transaction) => {
    if (transaction.quantity == null || !transaction.currency) return [];
    const rate = rateAt(transaction.currency, transaction.trade_date);
    if (rate == null) return [];
    const amount = convertCurrency(
      transaction.price * transaction.quantity,
      transaction.currency,
      displayCurrency,
      rate,
    );
    return [{
      date: transaction.trade_date,
      amount: transaction.kind === "sell" ? -amount : amount,
    }];
  });
  const performancePoints = calculateTimeWeightedPerformance(values, cashFlows);
  const periodPerformancePct = performancePoints.at(-1)?.performancePct ?? null;
  const startTimestamp = effectiveStartTimestamp ?? performancePoints[0]?.timestamp ?? timestamps[0];
  const benchmarkValues = (benchmarkHistory?.points ?? []).flatMap((point) => {
    if (!benchmarkCurrency) return [point];
    const date = new Date(point.timestamp).toISOString().slice(0, 10);
    const rate = rateAt(benchmarkCurrency, date);
    if (rate == null) return [];
    return [{
      timestamp: point.timestamp,
      value: convertCurrency(point.value, benchmarkCurrency, displayCurrency, rate),
    }];
  });
  const benchmarkPoints = normalizePerformanceSeries(
    benchmarkValues,
    startTimestamp,
  ).map((point) => ({ timestamp: point.timestamp, performancePct: point.value }));

  return {
    points: performancePoints,
    periodPerformancePct,
    benchmarkPoints,
    benchmarkLabel,
    startTimestamp,
  };
}

export async function getCirclePortfolioHistory(
  ownerIds: string[],
  displayCurrency: string,
  range: HistoryRange,
) {
  const histories = await Promise.all(
    ownerIds.map((id) => getPortfolioHistory(id, displayCurrency, range)),
  );

  const points = aggregatePerformanceHistories(histories.map((history) => history.points));
  return {
    points,
    periodPerformancePct: points.at(-1)?.performancePct ?? null,
  };
}
