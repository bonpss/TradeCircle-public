import { isIsin } from "@/lib/market-data-core";
import type { PortfolioImportRow } from "@/lib/actions/imports";
import type { ParsedTrade } from "@/lib/broker-import";

const CIC_OPERATION_LABEL = "Type d'opération";

export type CicOperation = {
  date: string;
  isin: string;
  name: string;
  side: "ACHAT" | "VENTE";
  quantity: number;
  price: number;
  currency: string;
  reference: string;
};

function normalizeLines(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .replace(/[\t\f\v\u00a0\u202f]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function field(lines: string[], label: string, error: string): string {
  const matches = lines.filter((line) => line.startsWith(label));
  if (matches.length !== 1) throw new Error(error);
  const value = matches[0].slice(label.length).trim();
  if (!value) throw new Error(error);
  return value;
}

function frenchNumber(value: string, label: string): number {
  const normalized = value.replace(/[ \u00a0\u202f]/g, "");
  if (!/^\d+(?:,\d+)?$/.test(normalized)) throw new Error(`${label} manquant ou invalide`);
  const number = Number(normalized.replace(",", "."));
  if (!Number.isFinite(number) || number <= 0) throw new Error(`${label} manquant ou invalide`);
  return number;
}

function isoDate(value: string): string {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/);
  if (!match) throw new Error("Date d'exécution manquante ou invalide");
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) throw new Error("Date d'exécution manquante ou invalide");
  return `${year}-${month}-${day}`;
}

/** Parses one text-extracted CIC Avis d'opération Bourse. */
export function parseCicOperation(text: string): CicOperation {
  if (!text.trim()) throw new Error("PDF CIC sans texte exploitable");
  const lines = normalizeLines(text);
  if (!lines.some((line) => line.startsWith("AVIS D'OPERATION BOURSE"))) {
    throw new Error("PDF CIC non reconnu — avis d'opération Bourse attendu");
  }
  const operationLines = lines.filter((line) => line.startsWith(CIC_OPERATION_LABEL));
  if (operationLines.length !== 1) {
    throw new Error("Le PDF CIC doit contenir exactement une opération");
  }

  const operation = operationLines[0].slice(CIC_OPERATION_LABEL.length).trim();
  if (operation !== "ACHAT" && operation !== "VENTE") {
    throw new Error(`Type d'opération CIC non pris en charge : ${operation || "inconnu"}`);
  }

  const quantity = frenchNumber(field(lines, "Quantité", "Quantité manquante ou invalide"), "Quantité");
  const security = field(lines, "Valeur", "Valeur manquante ou invalide");
  const securityMatch = security.match(/^(.+?)\s+\(([A-Z]{2}[A-Z0-9]{9}\d)\)$/);
  if (!securityMatch) throw new Error("Valeur ou ISIN manquant ou invalide");
  const name = securityMatch[1].trim();
  const isin = securityMatch[2];
  if (!name || !isIsin(isin)) throw new Error("Valeur ou ISIN manquant ou invalide");

  const execution = field(lines, "Cours d'exécution", "Cours d'exécution manquant ou invalide");
  const executionMatch = execution.match(/^(.+?)\s+([A-Z]{3})$/);
  if (!executionMatch) throw new Error("Cours d'exécution manquant ou invalide");
  const price = frenchNumber(executionMatch[1], "Cours d'exécution");
  const date = isoDate(field(lines, "Date et heure d'exécution", "Date d'exécution manquante ou invalide"));
  const reference = field(lines, "Référence de l'opération", "Référence de l'opération manquante ou invalide");
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(reference)) {
    throw new Error("Référence de l'opération manquante ou invalide");
  }

  return { date, isin, name, side: operation, quantity, price, currency: executionMatch[2], reference };
}

export function cicOperationToParsedTrade(operation: CicOperation): ParsedTrade {
  return {
    transactionId: `cic:${operation.reference}`,
    date: operation.date,
    isin: operation.isin,
    name: operation.name,
    type: operation.side === "ACHAT" ? "BUY" : "SELL",
    shares: operation.quantity,
    price: operation.price,
    currency: operation.currency,
  };
}

export function parseCicOperations(texts: string[]): ParsedTrade[] {
  return texts.map((text) => cicOperationToParsedTrade(parseCicOperation(text)));
}

export function parseCicOperationText(text: string): PortfolioImportRow[] {
  const operation = parseCicOperation(text);
  if (operation.side === "VENTE") throw new Error("Type d'opération VENTE non pris en charge");

  return [{
    rowId: `cic-${crypto.randomUUID()}`,
    date: operation.date,
    isin: operation.isin,
    name: operation.name,
    ticker: "",
    entryPrice: operation.price,
    quantity: operation.quantity,
    sourceTransactionIds: [`cic:${operation.reference}`],
  }];
}
