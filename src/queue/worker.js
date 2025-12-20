import { nextQueuedIntent, setIntentStatus, insertTradeLog } from "../db/index.js";
import { logger } from "../logger.js";
import { runMetaMaskSwap } from "../ui/tasks/metamask_swap.js";
// import { runMetaMaskPerps } from "../ui/tasks/metamask_perps.js";
import { runAbstractBridge } from "../ui/tasks/abstract_bridge.js";
import { runOpenSeaRewards } from "../ui/tasks/opensea_rewards.js";

console.log("Worker Started", new Date().toISOString());

const handlers = {
  metamask_swap: runMetaMaskSwap,
 // metamask_perps: runMetaMaskPerps,
  abstract_bridge: runAbstractBridge,
  opensea_rewards: runOpenSeaRewards,

    // Perps disabled: skip safely if any old intent exists in DB
  metamask_perps: async (payload) => {
    logger.info(`Skipping perps intent (disabled by region): ${JSON.stringify(payload)}`);
    return { chain: payload.chain || "Ethereum", protocol: "MetaMask", action: "PerpsSkipped", txHashes: [] };
  },
  review_opportunity: async (_payload) => {
    logger.info(`REVIEW REQUIRED: ${JSON.stringify(_payload)}`);
    return { chain:"", protocol:"", action:"Review", txHashes: [] };
  }
};

function isDue(intent) {
  return new Date(intent.scheduled_for).getTime() <= Date.now();
}

while (true) {
  const intent = nextQueuedIntent();
  if (!intent) {
    await new Promise(r => setTimeout(r, 4000));
    continue;
  }
  if (!isDue(intent)) {
    await new Promise(r => setTimeout(r, 4000));
    continue;
  }

  setIntentStatus(intent.id, "running");

  try {
    const payload = JSON.parse(intent.payload);
    const handler = handlers[intent.kind];
    if (!handler) throw new Error(`No handler for kind=${intent.kind}`);

    const result = await handler(payload);

    // Log any tx hashes to trade_log (for later gas hydration + Excel)
    const hashes = result?.txHashes || [];
    const urls = result?.txUrls || [];

    if (hashes.length) {
      hashes.forEach((h, i) => {
        insertTradeLog({
          ts: new Date().toISOString(),
          wallet_id: payload.walletId || "W1",
          chain: result.chain || payload.chain || "Ethereum",
          protocol: result.protocol || intent.kind,
          action: result.action || intent.kind,
          tx_hash: h,
          tx_url: urls[i] || null,
          notes: payload.notes || ""
        });
      });
    }

    setIntentStatus(intent.id, "done");
    logger.info(`Intent done: ${intent.kind} #${intent.id}`);
  } catch (e) {
    setIntentStatus(intent.id, "failed");
    logger.info(`Intent failed: ${intent.kind} #${intent.id} :: ${e.message}`);
  }

  await new Promise(r => setTimeout(r, 2000));
}
