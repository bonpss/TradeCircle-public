import assert from "node:assert/strict";
import test from "node:test";

import {
  cicOperationToParsedTrade,
  parseCicOperation,
  parseCicOperationText,
  parseCicOperations,
} from "@/lib/cic-import";

const BROOKFIELD_TEXT = `
AVIS D'OPERATION BOURSE
Nous vous confirmons l'exécution de votre ordre, donnant lieu à l'opération suivante :
Type d'opération ACHAT
Quantité 200
Valeur BROOKFIELD (CA11271J1075)
Lieu d'exécution NYSE
Date et heure d'exécution 10/08/2026 à 15:20
Cours d'exécution 43,9895 USD
Nouveau solde sur la valeur 200
Prix de revient unitaire de l'opération 38,33795 EUR
Référence de l'opération 22226B013571O001
Brut 8797,90 USD
Frais de transaction 0 EUR
`;

test("parseCicOperations maps every PDF operation and rejects a malformed batch", () => {
  const trades = parseCicOperations([
    BROOKFIELD_TEXT,
    BROOKFIELD_TEXT.replace("22226B013571O001", "22226B013571O002").replace("ACHAT", "VENTE"),
  ]);

  assert.equal(trades.length, 2);
  assert.equal(trades[0].transactionId, "cic:22226B013571O001");
  assert.equal(trades[1].type, "SELL");
  assert.throws(() => parseCicOperations([BROOKFIELD_TEXT, "not a CIC notice"]), /avis d'opération Bourse attendu/);
});

test("parseCicOperationText maps a CIC purchase using the execution quote", () => {
  const [row] = parseCicOperationText(BROOKFIELD_TEXT);

  assert.equal(row.date, "2026-08-10");
  assert.equal(row.isin, "CA11271J1075");
  assert.equal(row.name, "BROOKFIELD");
  assert.equal(row.ticker, "");
  assert.equal(row.entryPrice, 43.9895);
  assert.equal(row.quantity, 200);
  assert.deepEqual(row.sourceTransactionIds, ["cic:22226B013571O001"]);
});

test("parseCicOperation maps a sale to the sync trade shape", () => {
  const operation = parseCicOperation(BROOKFIELD_TEXT.replace("ACHAT", "VENTE"));

  assert.equal(operation.side, "VENTE");
  assert.equal(operation.currency, "USD");
  assert.deepEqual(cicOperationToParsedTrade(operation), {
    transactionId: "cic:22226B013571O001",
    date: "2026-08-10",
    isin: "CA11271J1075",
    name: "BROOKFIELD",
    type: "SELL",
    shares: 200,
    price: 43.9895,
    currency: "USD",
  });
});

test("initial import and sync use the same namespaced CIC duplicate key", () => {
  const [row] = parseCicOperationText(BROOKFIELD_TEXT);
  const trade = cicOperationToParsedTrade(parseCicOperation(BROOKFIELD_TEXT));

  assert.deepEqual(row.sourceTransactionIds, [trade.transactionId]);
});
test("parseCicOperationText accepts French thousands separators and decimals", () => {
  const text = BROOKFIELD_TEXT
    .replace("Quantité 200", "Quantité 1 234,50")
    .replace("Cours d'exécution 43,9895", "Cours d'exécution 1 234,50");

  const [row] = parseCicOperationText(text);
  assert.equal(row.quantity, 1234.5);
  assert.equal(row.entryPrice, 1234.5);
});

test("parseCicOperationText rejects missing strict fields", () => {
  assert.throws(
    () => parseCicOperationText(BROOKFIELD_TEXT.replace(/Cours d'exécution[^\n]+/, "")),
    /Cours d'exécution manquant ou invalide/,
  );
});

test("parseCicOperationText rejects sales and unknown operation types", () => {
  assert.throws(
    () => parseCicOperationText(BROOKFIELD_TEXT.replace("ACHAT", "VENTE")),
    /VENTE.*non pris en charge/,
  );
  assert.throws(
    () => parseCicOperationText(BROOKFIELD_TEXT.replace("ACHAT", "TRANSFERT")),
    /Type d'opération.*non pris en charge/,
  );
});

test("parseCicOperationText rejects ambiguous operation blocks", () => {
  assert.throws(
    () => parseCicOperationText(`${BROOKFIELD_TEXT}\nType d'opération ACHAT`),
    /exactement une opération/,
  );
});
