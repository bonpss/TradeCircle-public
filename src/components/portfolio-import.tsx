"use client";

import { useRef, useState, useTransition, type ChangeEvent, type DragEvent } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrokerSurvey } from "@/components/broker-survey";
import {
  importPortfolioRows,
  prepareCicPdfImport,
  preparePortfolioImport,
  type PortfolioImportRow,
} from "@/lib/actions/imports";
import { KNOWN_BROKERS, parseTradeRepublicRows } from "@/lib/broker-import";
import { todayIsoDate } from "@/lib/format";
import { MIN_TRADE_DATE } from "@/lib/trade-date";

const TRADE_REPUBLIC_STEPS = [
  "Dans l'app Trade Republic, ouvre ton Profil",
  "Relevés de compte → Export des transactions",
  "Choisis la période la plus large (depuis l'ouverture du compte) puis « Créer »",
  "Télécharge le CSV et dépose-le ci-dessous",
];
const CIC_STEPS = [
  "Dans ton espace CIC, ouvre l'avis d'opération Bourse",
  "Télécharge l'avis d'opération au format PDF",
  "Dépose le PDF ci-dessous (un seul avis d'achat par PDF)",
];

const BROKER_LABEL = new Map<string, string>(KNOWN_BROKERS.map((b) => [b.id, b.label]));

/**
 * `onImported` lets onboarding refresh its list of added positions.
 * `initialBrokers`/`initialOther` are the profile's broker survey answer; if
 * empty, the survey is shown inline before the import flow (whoever answers
 * here is also answering the survey — same mechanism as /courtier).
 */
export function PortfolioImport({
  onImported,
  initialBrokers = [],
  initialOther = null,
}: { onImported?: () => void; initialBrokers?: string[]; initialOther?: string | null } = {}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [brokers, setBrokers] = useState<string[]>(initialBrokers);
  const [rows, setRows] = useState<PortfolioImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const today = todayIsoDate();

  async function load(file: File) {
    setError(null);
    try {
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const isCsv = file.type === "text/csv" || /\.csv$/i.test(file.name);
      if (!isPdf && !isCsv) throw new Error("Dépose un CSV Trade Republic ou un PDF CIC");
      if (isPdf && !brokers.includes("cic")) throw new Error("L'import PDF est disponible pour le CIC");
      if (isCsv && !brokers.includes("trade_republic")) throw new Error("L'import CSV est disponible pour Trade Republic");
      if (isPdf) {
        const formData = new FormData();
        formData.set("file", file);
        startTransition(async () => {
          const result = await prepareCicPdfImport(formData);
          if (result.error) setError(result.error);
          else setRows(result.rows);
        });
        return;
      }
      const parsed = parseTradeRepublicRows(await file.text());
      if (parsed.length === 0) throw new Error("Aucun achat trouvé dans ce fichier");
      startTransition(async () => {
        const result = await preparePortfolioImport(parsed);
        if (result.error) setError(result.error);
        else setRows(result.rows);
      });
    } catch (reason) {
      setRows([]);
      setError(reason instanceof Error ? reason.message : "Fichier invalide");
    }
  }

  function update(rowId: string, field: keyof PortfolioImportRow, value: string) {
    setRows((current) => current.map((row) => row.rowId === rowId
      ? { ...row, [field]: field === "entryPrice" || field === "quantity" ? Number(value) : value, error: undefined }
      : row));
  }

  function submit() {
    startTransition(async () => {
      const result = await importPortfolioRows(rows);
      setError(result.error ?? null);
      // Keep only the rejected rows, with their reason, so they can be fixed
      // and re-imported; accepted rows are already saved.
      const rejected = new Map(result.rejected.map((item) => [item.rowId, item.error]));
      if (result.rejected.length > 0) {
        setRows((current) => current
          .filter((row) => rejected.has(row.rowId))
          .map((row) => ({ ...row, error: rejected.get(row.rowId) })));
      } else if (!result.imported && !result.skipped) {
        return;
      } else {
        setRows([]);
      }
      if (result.skipped) toast.success(`${result.skipped} opération(s) déjà importée(s), ignorée(s)`);
      if (!result.imported) return;
      toast.success(`${result.imported} achat(s) importé(s), dont ${result.merged} fusionné(s)`);
      onImported?.();
    });
  }

  if (brokers.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Quel(s) courtier(s) utilises-tu ?</p>
        <BrokerSurvey initialBrokers={initialBrokers} initialOther={initialOther} onSaved={setBrokers} />
      </div>
    );
  }

  const canImportTradeRepublic = brokers.includes("trade_republic");
  const canImportCic = brokers.includes("cic");
  if (!canImportTradeRepublic && !canImportCic) {
    const labels = brokers.map((id) => BROKER_LABEL.get(id) ?? id).join(", ");
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          L&apos;import automatique n&apos;est pas encore disponible pour {labels || "ton courtier"} — pour l&apos;instant, les imports
          disponibles sont Trade Republic (CSV) et CIC (PDF). C&apos;est noté, on priorisera selon la demande.
        </p>
        <button type="button" className="self-start text-xs text-muted-foreground underline" onClick={() => setBrokers([])}>
          Changer de courtier
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{canImportTradeRepublic && canImportCic ? "Trade Republic ou CIC" : canImportCic ? "CIC" : "Trade Republic"}</p>
        <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setBrokers([])}>
          Changer de courtier
        </button>
      </div>
      {canImportTradeRepublic && <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        {TRADE_REPUBLIC_STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>}
      {canImportCic && <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        {CIC_STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>}
      <input ref={inputRef} type="file" accept={canImportTradeRepublic && canImportCic ? ".csv,.pdf" : canImportCic ? ".pdf" : ".csv"} className="hidden" onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) void load(file);
      }} />
      <button
        type="button"
        className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center hover:bg-muted/40"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event: DragEvent<HTMLButtonElement>) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void load(file);
        }}
      >
        <FileSpreadsheet className="size-7 text-muted-foreground" />
        <span className="font-medium">Dépose ton fichier ici</span>
        <span className="text-xs text-muted-foreground">{canImportTradeRepublic && canImportCic ? ".csv Trade Republic ou .pdf CIC" : canImportCic ? ".pdf CIC" : ".csv Trade Republic"} · 100 lignes maximum</span>
      </button>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {rows.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">Vérifie et modifie les données avant l’import.</p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-200 text-sm">
              <thead><tr className="border-b bg-muted/40">
                {['Date','ISIN','Nom','Ticker','PRU','Quantité'].map((label) => <th key={label} className="px-2 py-2 text-left font-medium">{label}</th>)}
              </tr></thead>
              <tbody>{rows.map((row) => <tr key={row.rowId} className="border-b last:border-0">
                <td className="p-1">
                  <Input type="date" min={MIN_TRADE_DATE} max={today} value={row.date} aria-invalid={row.error ? true : undefined} onChange={(e) => update(row.rowId, "date", e.target.value)} />
                  {row.error && <p className="mt-1 text-xs text-destructive">{row.error}</p>}
                </td>
                <td className="p-1"><Input value={row.isin} onChange={(e) => update(row.rowId, "isin", e.target.value.toUpperCase())} /></td>
                <td className="p-1"><Input value={row.name} onChange={(e) => update(row.rowId, "name", e.target.value)} /></td>
                <td className="p-1"><Input value={row.ticker} onChange={(e) => update(row.rowId, "ticker", e.target.value.toUpperCase())} /></td>
                <td className="p-1"><Input type="number" step="any" value={row.entryPrice || ""} onChange={(e) => update(row.rowId, "entryPrice", e.target.value)} /></td>
                <td className="p-1"><Input type="number" step="any" value={row.quantity || ""} onChange={(e) => update(row.rowId, "quantity", e.target.value)} /></td>
              </tr>)}</tbody>
            </table>
          </div>
          <Button onClick={submit} disabled={pending || rows.some((row) => !row.ticker || !!row.error)}>
            <Upload className="size-4" />{pending ? "Import..." : `Importer ${rows.length} achat(s)`}
          </Button>
        </>
      )}
    </div>
  );
}
