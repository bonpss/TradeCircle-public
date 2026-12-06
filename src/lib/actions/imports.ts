"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFirstTradeDate, searchInstruments } from "@/lib/prices";
import { todayIsoDate } from "@/lib/format";
import { validateTradeDate } from "@/lib/trade-date";
import { createPosition } from "@/lib/actions/positions";
import { isIsin } from "@/lib/market-data-core";
import { extractCicPdfText, MAX_CIC_PDF_BYTES } from "@/lib/cic-pdf";
import { parseCicOperationText } from "@/lib/cic-import";

export type PortfolioImportRow = {
  rowId: string;
  date: string;
  isin: string;
  name: string;
  ticker: string;
  entryPrice: number;
  quantity: number;
  error?: string;
  /** Source refs recorded in broker_import_transactions for replay/dedup. CIC
   * references are namespaced with `cic:`; Trade Republic keeps raw ids. */
  sourceTransactionIds?: string[];
};

export type ImportRejection = { rowId: string; error: string };

export async function prepareCicPdfImport(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof Blob)) {
    return { error: "Fichier PDF CIC manquant", rows: [] as PortfolioImportRow[] };
  }
  if (file.size === 0 || file.size > MAX_CIC_PDF_BYTES) {
    return { error: "Le PDF CIC est vide ou trop volumineux", rows: [] as PortfolioImportRow[] };
  }

  let text: string;
  try {
    text = await extractCicPdfText(new Uint8Array(await file.arrayBuffer()));
  } catch (reason) {
    return {
      error: reason instanceof Error ? reason.message : "PDF CIC invalide",
      rows: [] as PortfolioImportRow[],
    };
  }

  let rows: PortfolioImportRow[];
  try {
    rows = parseCicOperationText(text);
  } catch (reason) {
    return {
      error: reason instanceof Error ? reason.message : "Opération CIC invalide",
      rows: [] as PortfolioImportRow[],
    };
  }
  return preparePortfolioImport(rows);
}

export async function preparePortfolioImport(rows: PortfolioImportRow[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié", rows: [] as PortfolioImportRow[] };
  if (rows.length === 0 || rows.length > 100) {
    return { error: "Le fichier doit contenir entre 1 et 100 lignes", rows: [] as PortfolioImportRow[] };
  }

  const today = todayIsoDate();
  const prepared: PortfolioImportRow[] = [];
  for (const row of rows) {
    const query = row.ticker || row.isin || row.name;
    const results = query ? await searchInstruments(query) : [];
    const match = results.find((result) => row.isin && result.isin === row.isin) ?? results[0];
    const ticker = row.ticker || match?.symbol || "";
    // Flag impossible dates up front so they can be fixed before the import;
    // importPortfolioRows re-checks each row through createPosition anyway.
    const dateError = ticker && row.date
      ? validateTradeDate(row.date, { ticker, firstTradeDate: await getFirstTradeDate(ticker), today })
      : null;
    prepared.push({
      ...row,
      ticker,
      name: row.name || match?.name || "",
      isin: row.isin || match?.isin || "",
      error: !ticker
        ? "Titre introuvable — indique le ticker manuellement"
        : !row.date
          ? "Date manquante ou invalide"
          : dateError
            ? dateError
            : !Number.isFinite(row.quantity) || row.quantity <= 0
              ? "Quantité manquante ou invalide"
              : undefined,
    });
  }
  return { rows: prepared };
}

export async function importPortfolioRows(rows: PortfolioImportRow[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié", imported: 0, merged: 0, skipped: 0, rejected: [] as ImportRejection[] };
  if (rows.length === 0 || rows.length > 100) {
    return { error: "Le fichier doit contenir entre 1 et 100 lignes", imported: 0, merged: 0, skipped: 0, rejected: [] as ImportRejection[] };
  }

  let imported = 0;
  let merged = 0;
  let skipped = 0;
  const errors: string[] = [];
  const rejected: ImportRejection[] = [];
  const reject = (row: PortfolioImportRow, index: number, reason: string) => {
    errors.push(`Ligne ${index + 2}: ${reason}`);
    rejected.push({ rowId: row.rowId, error: reason });
  };
  for (const [index, row] of rows.entries()) {
    if (!row.ticker || !row.date || !Number.isFinite(row.entryPrice) || row.entryPrice <= 0 || !Number.isFinite(row.quantity) || row.quantity <= 0) {
      reject(row, index, "données incomplètes");
      continue;
    }
    if (row.isin && !isIsin(row.isin)) {
      reject(row, index, "ISIN invalide");
      continue;
    }
    const cicTransactionIds = row.sourceTransactionIds?.filter((id) => id.startsWith("cic:")) ?? [];
    if (cicTransactionIds.length > 0) {
      const { data: seenRows, error: seenError } = await supabase
        .from("broker_import_transactions")
        .select("transaction_id")
        .eq("user_id", user.id)
        .in("transaction_id", cicTransactionIds);
      if (seenError) {
        reject(row, index, "impossible de vérifier le doublon CIC");
        continue;
      }
      if (seenRows?.some((seen) => cicTransactionIds.includes(seen.transaction_id))) {
        skipped++;
        continue;
      }
    }
    const formData = new FormData();
    formData.set("ticker", row.ticker);
    formData.set("instrument_name", row.name);
    formData.set("isin", row.isin);
    formData.set("entry_price", String(row.entryPrice));
    formData.set("quantity", String(row.quantity));
    formData.set("entry_date", row.date);
    const result = await createPosition(formData);
    if (result.error) reject(row, index, result.error);
    else {
      imported++;
      if (result.merged) merged++;
      if (row.sourceTransactionIds?.length) {
        await supabase.from("broker_import_transactions").upsert(
          row.sourceTransactionIds.map((transactionId) => ({ user_id: user.id, transaction_id: transactionId })),
          { onConflict: "user_id,transaction_id", ignoreDuplicates: true },
        );
      }
    }
  }

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");
  revalidatePath("/settings");
  return {
    imported,
    merged,
    skipped,
    rejected,
    error: errors.length
      ? `${errors.length} ligne(s) rejetée(s) : ${errors.slice(0, 5).join(" · ")}${errors.length > 5 ? " …" : ""}`
      : undefined,
  };
}
