export const PORTFOLIO_BENCHMARKS = [
  { id: "sp500", label: "S&P 500", ticker: "^GSPC" },
  { id: "cac40gr", label: "CAC 40 GR", ticker: "PX1GR.PA" },
  { id: "world", label: "MSCI World", ticker: "^990100-USD-STRD" },
  { id: "stoxx600", label: "STOXX 600", ticker: "^STOXX" },
] as const;

export type PortfolioBenchmarkId = (typeof PORTFOLIO_BENCHMARKS)[number]["id"];

export const DEFAULT_PORTFOLIO_BENCHMARK: PortfolioBenchmarkId = "sp500";

export function isPortfolioBenchmark(value: string | null): value is PortfolioBenchmarkId {
  return PORTFOLIO_BENCHMARKS.some((benchmark) => benchmark.id === value);
}

export function getPortfolioBenchmark(id: PortfolioBenchmarkId) {
  return PORTFOLIO_BENCHMARKS.find((benchmark) => benchmark.id === id)
    ?? PORTFOLIO_BENCHMARKS[0];
}
