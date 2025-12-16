import fs from "fs";
import Database from "better-sqlite3";
import { config } from "../config.js";

export const db = new Database(config.DB_PATH);

export function nowISO() {
  return new Date().toISOString();
}

export function initDb() {
  const schema = fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  db.exec(schema);
}

export function insertFinding(row) {
  const stmt = db.prepare(`
    INSERT INTO findings (source,title,url,summary,published_at,raw_json,created_at)
    VALUES (?,?,?,?,?,?,?)
  `);
  stmt.run(
    row.source,
    row.title,
    row.url,
    row.summary ?? null,
    row.published_at ?? null,
    row.raw_json ?? null,
    nowISO()
  );
}

export function upsertOpportunity(row) {
  const stmt = db.prepare(`
    INSERT INTO opportunities (url,title,chain,type,score,reasons,status,created_at)
    VALUES (?,?,?,?,?,?, 'new', ?)
    ON CONFLICT(url) DO UPDATE SET
      title=excluded.title,
      chain=excluded.chain,
      type=excluded.type,
      score=excluded.score,
      reasons=excluded.reasons
  `);
  stmt.run(
    row.url,
    row.title,
    row.chain ?? null,
    row.type ?? null,
    row.score,
    row.reasons ?? "",
    nowISO()
  );
}

export function listNewOpportunities(minScore = 85) {
  return db.prepare(`
    SELECT * FROM opportunities
    WHERE status='new' AND score >= ?
    ORDER BY score DESC
  `).all(minScore);
}

export function queueIntent(kind, payload, scheduledForISO) {
  db.prepare(`
    INSERT INTO intents (kind,payload,scheduled_for,status,created_at)
    VALUES (?,?,?,'queued',?)
  `).run(kind, JSON.stringify(payload), scheduledForISO, nowISO());
}

export function nextQueuedIntent() {
  return db.prepare(`
    SELECT * FROM intents
    WHERE status='queued'
    ORDER BY scheduled_for ASC
    LIMIT 1
  `).get();
}

export function setIntentStatus(id, status) {
  db.prepare(`UPDATE intents SET status=? WHERE id=?`).run(status, id);
}

export function insertTradeLog(row) {
  db.prepare(`
    INSERT INTO trade_log (
      ts,wallet_id,chain,protocol,action,from_token,from_amt,to_token,to_amt,
      fees_usd,tx_hash,tx_url,usd_in,usd_out,notes
    )
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    row.ts,
    row.wallet_id,
    row.chain,
    row.protocol ?? null,
    row.action ?? null,
    row.from_token ?? null,
    row.from_amt ?? null,
    row.to_token ?? null,
    row.to_amt ?? null,
    row.fees_usd ?? 0,
    row.tx_hash ?? null,
    row.tx_url ?? null,
    row.usd_in ?? null,
    row.usd_out ?? null,
    row.notes ?? null
  );
}

export function rowsMissingGas(limit = 200) {
  return db.prepare(`
    SELECT * FROM trade_log
    WHERE tx_hash IS NOT NULL AND gas_used IS NULL
    ORDER BY id DESC
    LIMIT ?
  `).all(limit);
}

export function updateTradeGasByTxHash(txHash, fields) {
  db.prepare(`
    UPDATE trade_log
    SET gas_used=?, gas_price_gwei=?, gas_fee_native=?, gas_fee_usd=?
    WHERE tx_hash=?
  `).run(
    fields.gas_used ?? null,
    fields.gas_price_gwei ?? null,
    fields.gas_fee_native ?? null,
    fields.gas_fee_usd ?? null,
    txHash
  );
}

export function exportAllTrades() {
  return db.prepare(`SELECT * FROM trade_log ORDER BY ts ASC`).all();
}
