import { chromium } from "@playwright/test";
import { config } from "../../config.js";
import { SITES } from "../sites.js";
import {
  assertKillSwitch,
  attachContextGuards,
  assertAllowlistedAndPinnedUrl,
  waitForMetaMaskPopup,
  handleMetaMaskConfirmation
} from "../../security/safety.js";
import { logger } from "../../logger.js";

export async function runAbstractBridge(payload) {
  assertKillSwitch();

  if (Number(payload.usd) > config.MAX_TX_USD) {
    throw new Error("Bridge amount exceeds MAX_TX_USD");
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
  await assertAllowlistedAndPinnedUrl(SITES.abstractBridge);
  await page.goto(SITES.abstractBridge, { waitUntil: "domcontentloaded" });
  
// If not connected, click Connect Wallet and allow you to approve in MetaMask
const connectBtn = page.getByRole("button", { name: /connect/i });
if (await connectBtn.count()) {
  const btn = connectBtn.first();
  if (await btn.isVisible()) {
    await btn.click({ timeout: 8000 });
    // A wallet picker may appear; you may need to click MetaMask manually
    await page.waitForTimeout(15000);
  }
}

  logger.info(`Abstract bridge page opened for ~$${payload.usd}. You may need to adjust selectors once.`);

  // Example: fill number input and click Bridge
  const amt = page.locator('input[type="number"]').first();
  if (await amt.count()) await amt.fill(String(payload.usd));

  const btn = page.getByRole("button", { name: /bridge/i });
  if (await btn.count()) await btn.click({ timeout: 15000 });

  const mm = await waitForMetaMaskPopup(context);
  await handleMetaMaskConfirmation(mm);

  await page.waitForTimeout(5000);

  // Try to capture explorer tx link
  let txHash = null;
  let txUrl = null;

  const link = page.locator('a[href*="/tx/"]').first();
  if (await link.count()) {
    txUrl = await link.getAttribute("href");
    const m = txUrl?.match(/\/tx\/(0x[a-fA-F0-9]{64})/);
    if (m) txHash = m[1];
  }

  await context.close();

  return { chain: payload.chain || "Ethereum", protocol: "Abstract", action: "Bridge", txHashes: txHash ? [txHash] : [], txUrls: txUrl ? [txUrl] : [] };
}
