import { chromium } from "@playwright/test";
import { config } from "../../config.js";
import { SITES } from "../sites.js";
import { assertKillSwitch, attachContextGuards, assertAllowlistedAndPinnedUrl } from "../../security/safety.js";
import { logger } from "../../logger.js";

export async function runOpenSeaRewards(payload) {
  assertKillSwitch();

  if (Number(payload.maxSpendUsd) > config.MAX_TX_USD) {
    throw new Error("OpenSea spend exceeds MAX_TX_USD");
  }

const context = await chromium.launchPersistentContext(config.BROWSER_PROFILE_DIR, {
  headless: config.HEADLESS,
  channel: "chrome",
  args: [
    "--disable-blink-features=AutomationControlled"
  ]
});

  attachContextGuards(context);

  const page = await context.newPage();
  await assertAllowlistedAndPinnedUrl(SITES.openseaRewards);
  await page.goto(SITES.openseaRewards, { waitUntil: "domcontentloaded" });

  logger.info("OpenSea Rewards page opened. Complete one low-cost voyage step manually if needed.");

  await page.waitForTimeout(20000);
  await context.close();

  return { chain: payload.chain || "Ethereum", protocol: "OpenSea", action: "Rewards", txHashes: [] };
}
