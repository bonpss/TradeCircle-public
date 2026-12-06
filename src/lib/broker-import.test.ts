import assert from "node:assert/strict";
import test from "node:test";

import { parseTradeRepublicRows, parseTradeRepublicTrades, sanitizeBrokerSelection } from "@/lib/broker-import";

const HEADER = "date,category,type,name,symbol,shares,price,currency";
const HEADER_WITH_ID = "transaction_id,date,category,type,name,symbol,shares,price,currency";

test("parseTradeRepublicRows keeps only TRADING/BUY rows and maps fields", () => {
  const csv = [
    HEADER,
    "2024-04-16,TRADING,BUY,Core MSCI World USD (Acc),IE00B4L5Y983,2.243133,89.161,EUR",
    "2024-06-20,TRADING,SELL,Apple,US0378331005,10,210.30,USD",
    "2024-04-08,CASH,CUSTOMER_INBOUND,,,,200.00,EUR",
  ].join("\n");
  const rows = parseTradeRepublicRows(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, "2024-04-16");
  assert.equal(rows[0].isin, "IE00B4L5Y983");
  assert.equal(rows[0].name, "Core MSCI World USD (Acc)");
  assert.equal(rows[0].entryPrice, 89.161);
  assert.equal(rows[0].quantity, 2.243133);
});

test("parseTradeRepublicRows drops a symbol that isn't an ISIN (crypto ticker)", () => {
  const csv = [HEADER, "2024-05-01,TRADING,BUY,Bitcoin,BTC,0.01,60000,EUR"].join("\n");
  const rows = parseTradeRepublicRows(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].isin, "");
  assert.equal(rows[0].name, "Bitcoin");
});

test("parseTradeRepublicRows nets BUY/SELL per instrument (average cost, partial sell)", () => {
  const csv = [
    HEADER,
    "2025-01-01,TRADING,BUY,NVIDIA,US67066G1040,2,100,EUR",
    "2025-02-01,TRADING,BUY,NVIDIA,US67066G1040,2,120,EUR",
    "2025-03-01,TRADING,SELL,NVIDIA,US67066G1040,-1,150,EUR",
  ].join("\n");
  const rows = parseTradeRepublicRows(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].quantity, 3);
  assert.equal(rows[0].entryPrice, 110); // avg cost of the original 4 shares, unchanged by the sell
  assert.equal(rows[0].date, "2025-01-01"); // earliest buy date
});

test("parseTradeRepublicRows drops a fully exited position", () => {
  const csv = [
    HEADER,
    "2025-01-01,TRADING,BUY,Orange,FR0000133308,1,9.378,EUR",
    "2025-01-01,TRADING,SELL,Orange,FR0000133308,-1,9.375,EUR",
  ].join("\n");
  assert.equal(parseTradeRepublicRows(csv).length, 0);
});

test("parseTradeRepublicRows carries the source transaction_ids netted into a lot", () => {
  const csv = [
    HEADER_WITH_ID,
    "T1,2025-01-01,TRADING,BUY,NVIDIA,US67066G1040,2,100,EUR",
    "T2,2025-02-01,TRADING,BUY,NVIDIA,US67066G1040,2,120,EUR",
  ].join("\n");
  const rows = parseTradeRepublicRows(csv);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].sourceTransactionIds, ["T1", "T2"]);
});

test("parseTradeRepublicRows rejects a file without the expected columns", () => {
  assert.throws(() => parseTradeRepublicRows("foo,bar\n1,2"));
});

test("sanitizeBrokerSelection keeps only known ids, dedupes, and trims the free text", () => {
  const result = sanitizeBrokerSelection(["revolut", "revolut", "bogus_id"], "  Fortuneo Junior  ");
  assert.deepEqual(result, { brokers: ["revolut"], other: "Fortuneo Junior" });
});

test("sanitizeBrokerSelection rejects an empty submission", () => {
  const result = sanitizeBrokerSelection([], "   ");
  assert.deepEqual(result, { error: "Choisis au moins un courtier (ou « Aucun »)" });
});

test("parseTradeRepublicTrades returns raw BUY and SELL rows with their transactionId", () => {
  const csv = [
    HEADER_WITH_ID,
    "tx-1,2024-04-16,TRADING,BUY,Core MSCI World USD (Acc),IE00B4L5Y983,2.243133,89.161,EUR",
    "tx-2,2024-06-20,TRADING,SELL,Apple,US0378331005,10,210.30,USD",
    "tx-3,2024-04-08,CASH,CUSTOMER_INBOUND,,,,200.00,EUR",
  ].join("\n");
  const trades = parseTradeRepublicTrades(csv);
  assert.equal(trades.length, 2);
  assert.deepEqual(trades[0], {
    transactionId: "tx-1", date: "2024-04-16", isin: "IE00B4L5Y983",
    name: "Core MSCI World USD (Acc)", type: "BUY", shares: 2.243133, price: 89.161,
  });
  assert.deepEqual(trades[1], {
    transactionId: "tx-2", date: "2024-06-20", isin: "US0378331005",
    name: "Apple", type: "SELL", shares: 10, price: 210.30,
  });
});

test("parseTradeRepublicTrades rejects a file without a transaction_id column", () => {
  const csv = [HEADER, "2024-04-16,TRADING,BUY,Core MSCI World,IE00B4L5Y983,1,89.161,EUR"].join("\n");
  assert.throws(() => parseTradeRepublicTrades(csv));
});

test("sanitizeBrokerSelection treats 'none' as exclusive", () => {
  const result = sanitizeBrokerSelection(["none", "binance"], "Kraken");
  assert.deepEqual(result, { brokers: ["none"], other: "" });
});
