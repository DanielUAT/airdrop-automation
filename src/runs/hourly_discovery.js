import { pollRSS } from "../discovery/rss.js";
import { config } from "../config.js";
import { db, upsertOpportunity } from "../db/index.js";
import { scoreFinding } from "../scoring/score.js";

function latestFindings(limit = 50) {
  return db.prepare(`SELECT * FROM findings ORDER BY id DESC LIMIT ?`).all(limit);
}

await pollRSS(config.RSS_FEEDS);

for (const f of latestFindings(80)) {
  if (!f.url) continue;
  const { score, reasons, type, chain } = scoreFinding({
    title: f.title,
    summary: f.summary || "",
    url: f.url
  });

  upsertOpportunity({ url: f.url, title: f.title, chain, type, score, reasons });
}

console.log("Discovery complete.");
