"use client";

import { useRef, useState, useTransition, type ChangeEvent, type DragEvent } from "react";
import { RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  prepareCicPdfSync,
  previewTradeRepublicSync,
  syncTradeRepublicImport,
  type SyncPreview,
} from "@/lib/actions/portfolio-sync";
import { parseTradeRepublicTrades, type ParsedTrade } from "@/lib/broker-import";

const KIND_LABEL: Record<SyncPreview["items"][number]["kind"], string> = {
  created: "Nouvelle position",
  strengthened: "Renforcée",
  sold: "Vente partielle",
  closed: "Clôturée",
};

/** Replays imports for the brokers selected on the profile. */
export function PortfolioSync({ brokers }: { brokers: string[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<SyncPreview | null>(null);
  const [trades, setTrades] = useState<ParsedTrade[] | null>(null);
  const [pending, startTransition] = useTransition();

  const canImportTradeRepublic = brokers.includes("trade_republic");
  const canImportCic = brokers.includes("cic");
  if (!canImportTradeRepublic && !canImportCic) return null;

  function reset() {
    setPreview(null);
    setTrades(null);
    setError(null);
  }

  function load(files: File[]) {
    setError(null);
    if (files.length === 0) {
      setError("Sélectionne au moins un fichier");
      return;
    }

    const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const isCsv = (file: File) => file.type === "text/csv" || /\.csv$/i.test(file.name);
    const pdfs = files.filter(isPdf);
    const csvs = files.filter(isCsv);
    const supportedFiles = canImportTradeRepublic && canImportCic
      ? "un CSV Trade Republic ou un PDF CIC"
      : canImportCic ? "un PDF CIC" : "un CSV Trade Republic";

    if (pdfs.length + csvs.length !== files.length) {
      setError(`Dépose ${supportedFiles}`);
      return;
    }
    if (pdfs.length > 5) {
      setError("Sélectionne au plus 5 PDF CIC à la fois");
      return;
    }
    if (pdfs.length > 0 && csvs.length > 0) {
      setError("Dépose soit un CSV Trade Republic, soit jusqu'à 5 PDF CIC (pas de mélange)");
      return;
    }
    if (csvs.length > 1) {
      setError("Sélectionne un seul CSV Trade Republic");
      return;
    }
    if (pdfs.length > 0 && !canImportCic) {
      setError("L'import PDF est disponible pour le CIC");
      return;
    }
    if (csvs.length > 0 && !canImportTradeRepublic) {
      setError("L'import CSV est disponible pour Trade Republic");
      return;
    }

    startTransition(async () => {
      try {
        let parsed: ParsedTrade[];
        if (pdfs.length > 0) {
          const formData = new FormData();
          pdfs.forEach((file) => formData.append("file", file));
          const result = await prepareCicPdfSync(formData);
          if (result.error) throw new Error(result.error);
          parsed = result.trades;
        } else {
          parsed = parseTradeRepublicTrades(await csvs[0].text());
        }
        if (parsed.length === 0) throw new Error(`Aucun ordre trouvé dans ${files.length > 1 ? "ces fichiers" : "ce fichier"}`);

        const result = await previewTradeRepublicSync(parsed);
        if (result.error) {
          setError(result.error);
          return;
        }
        if (result.items.length === 0) {
          toast.info(result.skippedAlreadyImported ? "Rien de nouveau depuis le dernier import" : `Aucun ordre à appliquer dans ${files.length > 1 ? "ces fichiers" : "ce fichier"}`);
          setOpen(false);
          return;
        }
        setTrades(parsed);
        setPreview(result);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Fichier invalide");
      }
    });
  }

  function confirm() {
    if (!trades) return;
    startTransition(async () => {
      const result = await syncTradeRepublicImport(trades);
      if (result.error) {
        setError(result.error);
        return;
      }
      const { created, strengthened, sold, closed, rejected } = result;
      const parts = [
        created ? `${created} achat(s)` : null,
        strengthened ? `${strengthened} position(s) renforcée(s)` : null,
        sold ? `${sold} vente(s)${closed ? ` dont ${closed} clôturée(s)` : ""}` : null,
      ].filter(Boolean);
      toast.success(parts.length ? parts.join(", ") : "Portefeuille mis à jour");
      if (rejected.length > 0) {
        setError(`${rejected.length} ligne(s) ignorée(s) : ${rejected.slice(0, 3).map((r) => r.reason).join(" · ")}`);
        return;
      }
      setOpen(false);
      reset();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) reset(); }}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>
        <RefreshCw className="size-4" />
        Mettre à jour le portefeuille
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mettre à jour le portefeuille</DialogTitle>
        </DialogHeader>
        {!preview ? (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-muted-foreground">
              {canImportTradeRepublic && canImportCic
                ? "Dépose un export CSV complet Trade Republic ou jusqu'à 5 avis d'opération PDF CIC (un seul avis par PDF) : seuls les ordres pas encore appliqués seront pris en compte."
                : canImportCic
                  ? "Dépose jusqu'à 5 avis d'opération PDF CIC (un seul avis par PDF) : seuls les ordres pas encore appliqués seront pris en compte."
                  : "Réexporte le CSV complet depuis Trade Republic (Profil → Relevés de compte → Export des transactions) : seuls les ordres pas encore appliqués seront pris en compte."}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept={canImportTradeRepublic && canImportCic ? ".csv,.pdf" : canImportCic ? ".pdf" : ".csv"}
              className="hidden"
              multiple
              onChange={(event: ChangeEvent<HTMLInputElement>) => load(Array.from(event.target.files ?? []))}
            />
            <button
              type="button"
              className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center hover:bg-muted/40"
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event: DragEvent<HTMLButtonElement>) => {
                event.preventDefault();
                const files = Array.from(event.dataTransfer.files);
                load(files);
              }}
            >
              <Upload className="size-6 text-muted-foreground" />
              <span className="font-medium">{pending ? "Analyse..." : "Dépose ton ou tes fichiers ici"}</span>
              <span className="text-xs text-muted-foreground">
                {canImportTradeRepublic && canImportCic ? ".csv Trade Republic ou jusqu'à 5 .pdf CIC" : canImportCic ? "Jusqu'à 5 .pdf CIC" : ".csv exporté depuis Trade Republic"}
              </span>
            </button>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-muted-foreground">Vérifie les changements avant de les appliquer.</p>
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-sm">
                <thead><tr className="border-b bg-muted/40">
                  {["Titre", "Changement", "Quantité", "Prix moyen"].map((label) => (
                    <th key={label} className="px-2 py-2 text-left font-medium">{label}</th>
                  ))}
                </tr></thead>
                <tbody>{preview.items.map((item) => (
                  <tr key={item.ticker} className="border-b last:border-0">
                    <td className="p-2">
                      <div className="font-medium">{item.name}</div>
                      <div className="text-xs text-muted-foreground">{item.ticker}</div>
                    </td>
                    <td className="p-2">{KIND_LABEL[item.kind]}</td>
                    <td className="p-2">{item.beforeQty} → {item.afterQty}</td>
                    <td className="p-2">{item.afterPrice ? item.afterPrice.toFixed(2) : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {preview.rejected.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {preview.rejected.length} ligne(s) ignorée(s) : {preview.rejected.slice(0, 3).map((r) => r.reason).join(" · ")}
              </p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset} disabled={pending}>
                Annuler
              </Button>
              <Button type="button" onClick={confirm} disabled={pending}>
                {pending ? "Application..." : "Valider les changements"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
