import { queueIntent, listNewOpportunities } from "../db/index.js";





function todayAt(hour, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
} 

const day = new Date().getDay(); // 0 Sun..6 Sat

// Core daily intents
 
queueIntent("metamask_swap",   { walletId: "W1", usd: 150, chain: "Ethereum" }, todayAt(10, 10));
//queueIntent("abstract_bridge", { walletId: "W1", usd: 40,  chain: "Ethereum" }, todayAt(12, 15));
//queueIntent("opensea_rewards", { walletId: "W1", maxSpendUsd: 40, chain: "Ethereum" }, todayAt(14, 10));




// Perps disabled for your region.
// Replacement: secondary swap only on Tue/Thu/Sat to reduce gas burn.
if ([2, 4, 6].includes(day)) {
  queueIntent(
    "metamask_swap",
    { walletId: "W1", usd: 50, chain: "Ethereum", notes: "Secondary swap (perps replacement)" },
    todayAt(16, 10)
  );
}

// Manual review queue
for (const o of listNewOpportunities(90).slice(0, 5)) {
  queueIntent("review_opportunity", { url: o.url, title: o.title, score: o.score }, todayAt(18, 0));
}

console.log("Daily plan queued.");
