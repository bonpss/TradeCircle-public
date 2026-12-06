import { isIsin } from "@/lib/market-data-core";
import type { PortfolioImportRow } from "@/lib/actions/imports";

export const KNOWN_BROKERS = [
  { id: "trade_republic", label: "Trade Republic" },
  { id: "cic", label: "CIC" },
  { id: "boursorama", label: "Boursorama" },
  { id: "fortuneo", label: "Fortuneo" },
  { id: "bourse_direct", label: "Bourse Direct" },
  { id: "degiro", label: "Degiro" },
  { id: "saxo", label: "Saxo" },
  { id: "interactive_brokers", label: "Interactive Brokers" },
  { id: "revolut", label: "Revolut" },
  { id: "etoro", label: "eToro" },
  { id: "binance", label: "Binance" },
  { id: "coinbase", label: "Coinbase" },
  { id: "crypto_com", label: "Crypto.com" },
] as const;

export type KnownBrokerId = (typeof KNOWN_BROKERS)[number]["id"];
export const BROKER_NONE = "none";

/**
 * Trims and validates a broker survey submission. "none" is exclusive: picking
 * it drops any other selection and the free-text field (it means "I won't say").
 */
export function sanitizeBrokerSelection(
  brokers: string[],
  other: string,
): { brokers: string[]; other: string } | { error: string } {
  const knownIds = new Set<string>([...KNOWN_BROKERS.map((b) => b.id), BROKER_NONE]);
  const clean = Array.from(new Set(brokers.filter((id) => knownIds.has(id))));
  const cleanOther = other.trim().slice(0, 200);
  if (clean.includes(BROKER_NONE)) return { brokers: [BROKER_NONE], other: "" };
  if (clean.length === 0 && !cleanOther) return { error: "Choisis au moins un courtier (ou « Aucun »)" };
  return { brokers: clean, other: cleanOther };
}

function normalizeHeader(value: unknown) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

function toDate(value: unknown): string {
  const raw = String(value ?? "").trim();
  const french = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (french) return `${french[3]}-${french[2].padStart(2, "0")}-${french[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw.slice(0, 10) : "";
}

function cellNumber(value: unknown) {
  return Number(String(value ?? "").replace(/\s/g, "").replace(",", "."));
}

/** RFC4180-ish split: handles quoted fields with embedded commas/semicolons. */
function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') inQuotes = false;
      else cell += char;
    } else if (char === '"') inQuotes = true;
    else if (char === delimiter) { cells.push(cell); cell = ""; }
    else cell += char;
  }
  cells.push(cell);
  return cells;
}

function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) return [];
  const delimiter = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  return lines.map((line) => splitCsvLine(line, delimiter));
}

type TRIndexes = {
  date: number; category: number; type: number; name: number;
  isin: number; shares: number; price: number; transactionId: number;
};

/** Shared CSV parsing + header detection used by both Trade Republic readers below. */
function parseTradeRepublicTable(text: string): { table: string[][]; indexes: TRIndexes } {
  const table = parseCsv(text);
  if (table.length < 2) throw new Error("Le fichier CSV Trade Republic est vide");
  const headers = table[0].map(normalizeHeader);
  const find = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const indexes = {
    date: find("date"), category: find("category"), type: find("type"), name: find("name"),
    isin: find("symbol"), shares: find("shares"), price: find("price"), transactionId: find("transaction_id"),
  };
  if (indexes.date < 0 || indexes.category < 0 || indexes.type < 0 || indexes.shares < 0 || indexes.price < 0) {
    throw new Error("Format de fichier non reconnu — exporte bien le CSV depuis Trade Republic (pas le PDF)");
  }
  return { table, indexes };
}

/**
 * Parses Trade Republic's native "Transaction export" CSV (Profil > Relevés de
 * compte > Export des transactions). Only buy/sell trades are used — cash
 * movements, dividendes, interest, transfers and corporate actions (splits,
 * ISIN changes, migrations) are silently skipped since Tracle doesn't track
 * those yet. Buys and sells are netted per instrument (average cost method,
 * same as createPosition's merge logic) because Tracle imports a *position*,
 * not a full trade ledger: a fully exited line is dropped, a partially sold
 * one keeps its average buy price with the remaining quantity.
 * shortcut: only tested against the documented `category,type,name,symbol,shares,price` export
 * columns; if Trade Republic renames them, widen the header matching below.
 */
export function parseTradeRepublicRows(text: string): PortfolioImportRow[] {
  const { table, indexes } = parseTradeRepublicTable(text);

  type Lot = { name: string; isin: string; quantity: number; cost: number; firstDate: string; transactionIds: string[] };
  const lots = new Map<string, Lot>();
  for (const row of table.slice(1)) {
    const type = row[indexes.type]?.toUpperCase();
    if (row[indexes.category]?.toUpperCase() !== "TRADING" || (type !== "BUY" && type !== "SELL")) continue;
    const symbol = (row[indexes.isin] ?? "").trim().toUpperCase();
    const name = indexes.name >= 0 ? (row[indexes.name] ?? "").trim() : "";
    const key = symbol || name;
    if (!key) continue;
    const date = toDate(row[indexes.date]);
    const shares = Math.abs(cellNumber(row[indexes.shares]));
    const price = cellNumber(row[indexes.price]);
    const lot = lots.get(key) ?? { name, isin: isIsin(symbol) ? symbol : "", quantity: 0, cost: 0, firstDate: date, transactionIds: [] };
    if (type === "BUY") {
      lot.quantity += shares;
      lot.cost += shares * price;
      if (date && (!lot.firstDate || date < lot.firstDate)) lot.firstDate = date;
    } else {
      const avgCost = lot.quantity > 0 ? lot.cost / lot.quantity : 0;
      lot.quantity -= shares;
      lot.cost = avgCost * lot.quantity;
    }
    if (indexes.transactionId >= 0) {
      const transactionId = (row[indexes.transactionId] ?? "").trim();
      if (transactionId) lot.transactionIds.push(transactionId);
    }
    lots.set(key, lot);
  }

  return Array.from(lots.values())
    .filter((lot) => lot.quantity > 1e-9)
    .map((lot, index) => ({
      rowId: `${index}-${crypto.randomUUID()}`,
      date: lot.firstDate,
      isin: lot.isin,
      name: lot.name,
      ticker: "",
      entryPrice: lot.cost / lot.quantity,
      quantity: lot.quantity,
      sourceTransactionIds: lot.transactionIds,
    }));
}

export type ParsedTrade = {
  transactionId: string;
  date: string;
  isin: string;
  name: string;
  type: "BUY" | "SELL";
  shares: number;
  price: number;
  currency?: string;
};

/**
 * Same CSV as parseTradeRepublicRows, but returns the raw individual
 * TRADING buy/sell rows (not netted into a position) so "Mettre à jour le
 * portefeuille" can replay only the trades not yet applied, by transactionId.
 */
export function parseTradeRepublicTrades(text: string): ParsedTrade[] {
  const { table, indexes } = parseTradeRepublicTable(text);
  if (indexes.transactionId < 0) {
    throw new Error("Format de fichier non reconnu — exporte bien le CSV depuis Trade Republic (pas le PDF)");
  }

  const trades: ParsedTrade[] = [];
  for (const row of table.slice(1)) {
    const type = row[indexes.type]?.toUpperCase();
    if (row[indexes.category]?.toUpperCase() !== "TRADING" || (type !== "BUY" && type !== "SELL")) continue;
    const transactionId = (row[indexes.transactionId] ?? "").trim();
    if (!transactionId) continue;
    const symbol = (row[indexes.isin] ?? "").trim().toUpperCase();
    trades.push({
      transactionId,
      date: toDate(row[indexes.date]),
      isin: isIsin(symbol) ? symbol : "",
      name: indexes.name >= 0 ? (row[indexes.name] ?? "").trim() : "",
      type,
      shares: Math.abs(cellNumber(row[indexes.shares])),
      price: cellNumber(row[indexes.price]),
    });
  }
  return trades;
}
