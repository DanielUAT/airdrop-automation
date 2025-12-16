 import { queueIntent, listNewOpportunities } from "../db/index.js";

function todayAt(hour, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// Core daily intents (start small; scale later)
queueIntent("metamask_swap",   { walletId:"W1", usd:150, chain:"Ethereum" }, todayAt(10, 10));
queueIntent("abstract_bridge", { walletId:"W1", usd:40,  chain:"Ethereum" }, todayAt(12, 15));
queueIntent("opensea_rewards", { walletId:"W1", maxSpendUsd:40, chain:"Ethereum" }, todayAt(14, 10));

// Perps only M/W/F example
const day = new Date().getDay(); // 0 Sun..6 Sat 
if ([1,3,5].includes(day)) { 
  queueIntent("metamask_perps", { walletId:"W1", collateralUsd:100, chain:"Ethereum" }, todayAt(16, 10));
}

// Manual review queue for new high-score opps
for (const o of listNewOpportunities(90).slice(0, 5)) {
  queueIntent("review_opportunity", { url:o.url, title:o.title, score:o.score }, todayAt(18, 0));
}

console.log("Daily plan queued.");
