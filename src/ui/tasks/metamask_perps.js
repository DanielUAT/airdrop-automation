import { chromium } from "@playwright/test";
import { config } from "../../config.js";
import { SITES } from "../sites.js";
import {
  assertKillSwitch,
  attachContextGuards,
  assertAllowlistedAndPinnedUrl
} from "../../security/safety.js";
import { logger } from "../../logger.js";

export async function runMetaMaskPerps(payload) {
  assertKillSwitch();

  if (Number(payload.collateralUsd) > config.MAX_TX_USD) {
    throw new Error("Perps collateral exceeds MAX_TX_USD");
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
  await assertAllowlistedAndPinnedUrl(SITES.metamaskPerps);
  await page.goto(SITES.metamaskPerps, { waitUntil: "domcontentloaded" });

  // NOTE: Perps UI varies a lot.
  // This task is intentionally "semi-automated": it opens the page and you execute 1x–2x position manually.
  logger.info("Perps page opened. Use 1x–2x leverage, open + close same day.");

  await page.waitForTimeout(20000);
  await context.close();

  return { chain: payload.chain || "Ethereum", protocol: "MetaMask", action: "Perps", txHashes: [] };
}
