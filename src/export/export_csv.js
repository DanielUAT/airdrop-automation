import fs from "fs";
import { exportAllTrades } from "../db/index.js";

function csvEscape(v) {
  const s = String(v ?? "");
  return `"${s.replaceAll('"', '""')}"`;
}

export function exportTradesToCSV(path = "./exports/trades.csv") {
  const rows = exportAllTrades();
  fs.mkdirSync("./exports", { recursive: true });

  const cols = [
    "ts","wallet_id","chain","protocol","action","from_token","from_amt","to_token","to_amt",
    "fees_usd","tx_hash","tx_url","gas_used","gas_price_gwei","gas_fee_native","gas_fee_usd",
    "usd_in","usd_out","notes"
  ];

  const lines = [];
  lines.push(cols.join(","));

  for (const r of rows) {
    lines.push(cols.map(c => csvEscape(r[c])).join(","));
  }

  fs.writeFileSync(path, lines.join("\n"));
}
