import { inferChain, inferType } from "./rules.js";

const HIGH_VALUE = ["rewards", "points", "season", "snapshot", "claim", "foundation", "airdrop"];
const RISKY = ["dm for link", "airdrop now", "limited time private", "drain", "connect wallet to claim"];

export function scoreFinding({ title, summary, url }) {
  const text = `${title} ${summary}`.toLowerCase();

  let score = 50;
  const reasons = [];

  for (const k of HIGH_VALUE) {
    if (text.includes(k)) { score += 8; reasons.push(`+${k}`); }
  }
  for (const k of RISKY) {
    if (text.includes(k)) { score -= 25; reasons.push(`-${k}`); }
  }

  // Prefer known official domains (expand as you like)
  if (/(metamask\.io|opensea\.io|abstract\.xyz|asterdex\.com)/.test(url)) {
    score += 20; reasons.push("+official_domain");
  }

  const type = inferType(title, summary);
  const chain = inferChain(title, summary);

  if (type === "claim") score += 10;
  if (type === "points") score += 10;

  score = Math.max(0, Math.min(100, score));
  return { score, reasons: reasons.join(","), type, chain };
}
