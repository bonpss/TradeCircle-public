/**
 * One-shot / periodic seed of public.tickers, run manually:
 *
 *   npm run seed:tickers
 *   npm run seed:tickers -- --fixture=scripts/fixtures/tickers-sample.json
 *
 * Two sources, because neither free tier offers one bulk "everything" dump
 * as of 2026-09:
 *  - US/OTC bulk list: Finnhub's `/stock/symbol?exchange=US` is free and
 *    returns ~30k tickers (we keep major-exchange common stocks/ADRs/REITs,
 *    ~5.5k rows) — every other Finnhub exchange requires a paid plan.
 *  - Europe: FMP's old `/stock/list` bulk dump is now paid-only; only its
 *    `search-symbol` (exact ticker lookup) stayed free, and Finnhub's
 *    per-exchange bulk list is US-only on the free tier too. So instead of a
 *    dump, we scrape the constituent tables of the major European indices
 *    (CAC 40, DAX, FTSE 100, FTSE MIB, IBEX 35, SMI, AEX, BEL 20) straight
 *    from Wikipedia — maintained by editors, no API key, no rate limit —
 *    and resolve each ticker individually via FMP search-symbol to get a
 *    proper name/exchange. See EUROPEAN_INDEX_CONFIGS to add more indices.
 *
 * Requires FINNHUB_API_KEY, FMP_API_KEY, NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY (bypasses RLS — never expose this key client-side).
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import type { Database } from "../src/lib/database.types";

type TickerRow = Database["public"]["Tables"]["tickers"]["Insert"];

const FINNHUB_ALLOWED_MICS = new Set(["XNAS", "XNYS", "ARCX", "BATS", "XASE"]);
const FINNHUB_ALLOWED_TYPES = new Set(["Common Stock", "ADR", "REIT"]);
const FINNHUB_EXCHANGE_LABELS: Record<string, string> = {
  XNAS: "NASDAQ",
  XNYS: "NYSE",
  ARCX: "NYSE Arca",
  BATS: "Cboe BZX",
  XASE: "NYSE American",
};

// Wikipedia pages whose "constituents" wikitable we scrape for tickers.
// `hint` locates the right table: either a unique id="..." on the table's
// opening line, or (when the page doesn't tag the table) a nearby heading
// that appears just before it. `suffixIfMissing` is appended to tickers
// listed without an exchange suffix (e.g. UK/CH/BE tables list bare codes).
const EUROPEAN_INDEX_CONFIGS = [
  { name: "CAC 40", page: "CAC_40", hint: 'id="constituents"' },
  { name: "DAX", page: "DAX", hint: 'id="constituents"' },
  { name: "FTSE 100", page: "FTSE_100_Index", hint: 'id="constituents"', suffixIfMissing: ".L" },
  { name: "FTSE MIB", page: "FTSE_MIB", hint: 'id="constituents"' },
  { name: "AEX", page: "AEX_index", hint: 'id="constituents"' },
  { name: "IBEX 35", page: "IBEX_35", hint: 'id="components"' },
  { name: "SMI", page: "Swiss_Market_Index", hint: "Current constituents", suffixIfMissing: ".SW" },
  { name: "BEL 20", page: "BEL_20", hint: "==Constituents==", suffixIfMissing: ".BR" },
];

const BATCH_SIZE = 500;
const FMP_REQUEST_DELAY_MS = 250;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function titleCase(upper: string) {
  const lowerWords = new Set(["of", "and", "the", "for"]);
  return upper
    .toLowerCase()
    .split(" ")
    .map((word, i) =>
      i > 0 && lowerWords.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

async function fetchUsBulk(): Promise<TickerRow[]> {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    throw new Error("FINNHUB_API_KEY is not configured");
  }

  const url = `https://finnhub.io/api/v1/stock/symbol?exchange=US&token=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Finnhub bulk list request failed: ${res.status} ${res.statusText}`);
  }
  const raw: { symbol: string; description: string; mic: string; type: string }[] =
    await res.json();

  const rows: TickerRow[] = [];
  for (const entry of raw) {
    if (!FINNHUB_ALLOWED_MICS.has(entry.mic) || !FINNHUB_ALLOWED_TYPES.has(entry.type)) {
      continue;
    }
    if (!entry.symbol || !entry.description) continue;

    rows.push({
      symbol: entry.symbol.toUpperCase(),
      name: titleCase(entry.description),
      exchange: FINNHUB_EXCHANGE_LABELS[entry.mic] ?? entry.mic,
      updated_at: new Date().toISOString(),
    });
  }
  return rows;
}

// Strips wiki markup from a header cell (`style="..."|`, `[[link|label]]`,
// refs) down to plain lowercased text, so we can find the "Ticker" column.
function cleanWikiHeader(cell: string): string {
  return cell
    .replace(/style="[^"]*"\|/g, "")
    .replace(/width="?\d+"?\|/g, "")
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/<ref[^>]*\/?>.*?(<\/ref>)?/g, "")
    .trim()
    .toLowerCase();
}

// Pulls a ticker out of a data cell, which is variously a plain code
// ("AI.PA"), a template ("{{FWB link|ADS.DE}}", "{{SWX3|NOVN}}",
// "{{EuronextBrussels|ABI|...}}") or an external link ("[url ACS.MC]").
function extractWikiTicker(rawCell: string): string | null {
  let cell = rawCell.trim();
  let m = cell.match(/\{\{[^|{}]+\|([A-Za-z0-9.]+)/);
  if (m) return m[1].toUpperCase();
  m = cell.match(/\[https?:\/\/\S+\s+([A-Za-z0-9.]+)\]/);
  if (m) return m[1].toUpperCase();
  cell = cell.replace(/<ref[^>]*\/?>.*?(<\/ref>)?/g, "").trim();
  if (/^[A-Za-z0-9]{1,6}(\.[A-Za-z]{1,3})?$/.test(cell)) return cell.toUpperCase();
  return null;
}

// The table's opening "{|" is either on the same line as `hint` (an
// id="..." attribute) or on the next table after `hint` (a heading).
function findWikiTableStart(text: string, hintIdx: number): number {
  const lineStart = text.lastIndexOf("\n", hintIdx) + 1;
  const nl = text.indexOf("\n", hintIdx);
  const line = text.slice(lineStart, nl === -1 ? text.length : nl);
  const inline = line.indexOf("{|");
  if (inline !== -1) return lineStart + inline;
  return text.indexOf("{|", hintIdx);
}

function parseWikiTickers(text: string, hint: string, suffixIfMissing?: string): string[] {
  const hintIdx = text.indexOf(hint);
  if (hintIdx === -1) return [];

  const start = findWikiTableStart(text, hintIdx);
  // Skip the "{| class=..." line itself — it isn't a header/data row and,
  // for tables with no "|-" before the header, would otherwise become a
  // spurious first cell that shifts every column index by one.
  const contentStart = text.indexOf("\n", start) + 1;
  const end = text.indexOf("\n|}", start);
  const block = text.slice(contentStart, end);
  const segments = ("\n" + block).split("\n|-");

  let tickerCol: number | null = null;
  const tickers: string[] = [];

  for (const seg of segments) {
    const cells = ("\n" + seg)
      .split(/\n[!|]|!!|\|\|/)
      .map((c) => c.trim())
      .filter((c) => c !== "");
    if (cells.length === 0) continue;

    if (tickerCol === null) {
      const idx = cells.map(cleanWikiHeader).findIndex((h) => h.includes("ticker"));
      if (idx !== -1) tickerCol = idx;
      continue;
    }

    if (tickerCol < cells.length) {
      let t = extractWikiTicker(cells[tickerCol]);
      if (t) {
        if (suffixIfMissing && !t.includes(".")) t += suffixIfMissing;
        tickers.push(t);
      }
    }
  }
  return tickers;
}

async function fetchEuropeanIndexTickers(): Promise<string[]> {
  const all = new Set<string>();
  for (const cfg of EUROPEAN_INDEX_CONFIGS) {
    const url = `https://en.wikipedia.org/w/index.php?title=${cfg.page}&action=raw`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`Failed to fetch Wikipedia page for ${cfg.name}: ${res.status}`);
      continue;
    }
    const tickers = parseWikiTickers(await res.text(), cfg.hint, cfg.suffixIfMissing);
    if (tickers.length === 0) {
      console.warn(`Found 0 tickers for ${cfg.name} — Wikipedia's table format may have changed`);
    } else {
      console.log(`${cfg.name}: ${tickers.length} tickers`);
    }
    tickers.forEach((t) => all.add(t));
  }
  return [...all];
}

async function fetchEuropeanCurated(): Promise<TickerRow[]> {
  const apiKey = process.env.FMP_API_KEY;
  if (!apiKey) {
    throw new Error("FMP_API_KEY is not configured");
  }

  const symbols = await fetchEuropeanIndexTickers();
  console.log(`Resolving ${symbols.length} European tickers via FMP...`);

  const rows: TickerRow[] = [];
  for (const symbol of symbols) {
    const url = `https://financialmodelingprep.com/stable/search-symbol?query=${encodeURIComponent(symbol)}&apikey=${apiKey}`;
    const res = await fetch(url);
    if (res.status === 429) {
      // FMP's free tier caps requests per day, not per second/minute — a
      // 429 here won't clear up by slowing down or retrying, only by
      // waiting for the daily reset. Stop early instead of burning the
      // rest of the list on requests that are guaranteed to fail too.
      console.warn(
        `FMP rate limit hit after resolving ${rows.length}/${symbols.length} tickers. ` +
          `Free tier daily quota exhausted — rerun later (resets ~daily) to pick up the rest.`,
      );
      break;
    }
    if (res.ok) {
      const results: { symbol: string; name: string; exchange: string }[] = await res.json();
      const match = results.find((r) => r.symbol === symbol);
      if (match) {
        rows.push({
          symbol: match.symbol,
          name: match.name,
          exchange: match.exchange,
          updated_at: new Date().toISOString(),
        });
      } else {
        console.warn(`No exact FMP match for ${symbol}, skipping`);
      }
    } else {
      console.warn(`FMP lookup failed for ${symbol}: ${res.status}`);
    }
    await sleep(FMP_REQUEST_DELAY_MS);
  }
  return rows;
}

async function fetchFixture(path: string): Promise<TickerRow[]> {
  console.log(`Reading fixture from ${path} (no network calls)`);
  const raw: { symbol: string; name: string; exchange?: string }[] = JSON.parse(
    readFileSync(path, "utf-8"),
  );
  return raw.map((r) => ({
    symbol: r.symbol.toUpperCase(),
    name: r.name,
    exchange: r.exchange ?? null,
    updated_at: new Date().toISOString(),
  }));
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required",
    );
  }

  const fixtureArg = process.argv.find((a) => a.startsWith("--fixture="));

  let rows: TickerRow[];
  if (fixtureArg) {
    rows = await fetchFixture(fixtureArg.slice("--fixture=".length));
  } else {
    console.log("Fetching US bulk list from Finnhub...");
    const us = await fetchUsBulk();
    console.log(`Kept ${us.length} US tickers`);

    const europe = await fetchEuropeanCurated();
    console.log(`Resolved ${europe.length} European tickers`);

    rows = [...us, ...europe];
  }

  console.log(`Upserting ${rows.length} tickers total`);

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey);

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase
      .from("tickers")
      .upsert(batch, { onConflict: "symbol" });
    if (error) {
      throw new Error(`Upsert failed at batch ${i / BATCH_SIZE}: ${error.message}`);
    }
    console.log(`Upserted ${Math.min(i + BATCH_SIZE, rows.length)}/${rows.length}`);
  }

  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
