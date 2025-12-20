// src/ui/tasks/abstract_bridge.js
// ABS Native Bridge task (manual-confirm friendly, no private keys)

import { config } from "../../config.js";
import { logger } from "../../logger.js";
import {
  assertKillSwitch,
  assertAllowlistedAndPinnedUrl,
  waitForMetaMaskPopup,
  handleMetaMaskConfirmation
} from "../../security/safety.js";
import { launchChromeWithProfile } from "../launch.js";
import { SITES } from "../sites.js";

/**
 * Ensure we are on the ABS native bridge host (protect against “install metamask” redirects).
 */
async function ensureOnAbsNativeBridge(page, targetUrl) {
  const mustHost = new URL(targetUrl).hostname;

  // Check immediately
  let host = "";
  try {
    host = new URL(page.url()).hostname;
  } catch {
    host = "";
  }

  if (host && host !== mustHost) {
    logger.info(`Redirected to ${page.url()} — forcing back to ${targetUrl}`);
    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
  }

  // Also guard future same-tab navigations
  page.on("framenavigated", async (frame) => {
    if (frame !== page.mainFrame()) return;
    try {
      const h = new URL(page.url()).hostname;
      if (h !== mustHost) {
        logger.info(`Same-tab redirect to ${page.url()} — forcing back to ${targetUrl}`);
        await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
      }
    } catch {
      // If URL unparsable, ignore; safety.js will catch unexpected new pages
    }
  });
}

/**
 * Connect wallet if needed (manual confirm friendly).
 * IMPORTANT: never click “Install/Download”.
 */
async function connectWalletIfNeeded(page) {
  // Don’t click install/download buttons
  const installBtn = page.getByRole("button", { name: /install|download|get metamask/i }).first();
  if (await installBtn.count()) {
    logger.info("Install/Download MetaMask button detected — not clicking it.");
  }

  // Try common connect labels
  const connectBtn = page.getByRole("button", { name: /connect wallet|connect/i }).first();
  if (await connectBtn.count() && await connectBtn.isVisible()) {
    await connectBtn.click({ timeout: 15000 }).catch(() => {});

    // Wallet picker modal may appear
    const mmChoice = page.getByRole("button", { name: /metamask/i }).first();
    if (await mmChoice.count() && await mmChoice.isVisible()) {
      await mmChoice.click({ timeout: 15000 }).catch(() => {});
    }

    // Give time for MetaMask popup + manual approval
    await page.bringToFront();
    await page.waitForTimeout(12000);
  }
}

/**
 * Find the bridge amount input (robust fallbacks).
 * Many bridges use styled inputs; don’t assume type=number.
 */
async function findBridgeAmountInput(page) {
  const roleCandidates = [
    page.getByRole("textbox", { name: /amount|you send|send|from/i }).first(),
    page.getByRole("spinbutton", { name: /amount|you send|send|from/i }).first()
  ];

  for (const loc of roleCandidates) {
    try {
      if (await loc.count() && await loc.isVisible()) return loc;
    } catch {}
  }

  const cssCandidates = [
    '[data-testid*="amount"] input',
    '[data-testid*="from"] input',
    'input[inputmode="decimal"]',
    'input[type="text"][inputmode="decimal"]',
    'input[type="number"]',
    'input[placeholder="0"]',
    'input[placeholder*="0"]',
    'input[type="text"]'
  ];

  for (const sel of cssCandidates) {
    const loc = page.locator(sel).first();
    try {
      if (await loc.count() && await loc.isVisible()) return loc;
    } catch {}
  }

  throw new Error("Could not find amount input on ABS native bridge page.");
}

/**
 * Find and click the primary Bridge button (robust fallbacks).
 */
async function clickBridgeButton(page) {
  // Prefer exact “Bridge” label if present
  const exact = page.getByRole("button", { name: /^bridge$/i }).first();
  if (await exact.count() && await exact.isEnabled().catch(() => false)) {
    await exact.click({ timeout: 15000 });
    return;
  }

  // Fallback: anything containing “Bridge”
  const fallback = page.getByRole("button", { name: /bridge/i }).first();
  if (await fallback.count()) {
    await fallback.click({ timeout: 15000 });
    return;
  }

  throw new Error("Could not find Bridge button on ABS native bridge page.");
}

export async function runAbstractBridge(payload) {
  assertKillSwitch();

  const usd = Number(payload.usd || 0);
  if (!usd || usd <= 0) throw new Error("Bridge payload.usd must be > 0");
  if (usd > config.MAX_TX_USD) throw new Error("Bridge amount exceeds MAX_TX_USD");

  const context = await launchChromeWithProfile();

  try {
    const page = await context.newPage();

    // ✅ Updated target: ABS Native Bridge
    // Make sure your sites.js has SITES.absNativeBridge set to "https://native-bridge.abs.xyz/"
    const targetUrl =
      SITES?.absNativeBridge ||
      SITES?.abstractBridge || // (legacy key, if you kept the name)
      "https://native-bridge.abs.xyz/";

    // Safety: allowlist + (optional) TLS pin check
    await assertAllowlistedAndPinnedUrl(targetUrl);

    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
await page.pause();
    // Guard against same-tab redirects to install pages / wrong hosts
    await ensureOnAbsNativeBridge(page, targetUrl);

    logger.info(`ABS native bridge opened for ~$${usd}. URL=${page.url()}`);

    // Ensure wallet is connected (manual-friendly)
    await connectWalletIfNeeded(page);

    // Fill amount
    const amountInput = await findBridgeAmountInput(page);
    await amountInput.click({ timeout: 15000 });
    await amountInput.fill("");
    await amountInput.type(String(usd), { delay: 30 });
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1000);

    // Click Bridge
    await clickBridgeButton(page);

    // Wait for MetaMask confirm popup (bridges can take longer)
    const mm = await waitForMetaMaskPopup(context, 30000);
    await handleMetaMaskConfirmation(mm); // respects manual confirm mode

    await page.waitForTimeout(5000);

    // Try to capture explorer tx link (best-effort)
    let txHash = null;
    let txUrl = null;

    const link = page.locator('a[href*="/tx/"], a[href*="etherscan.io/tx/"], a[href*="arbiscan.io/tx/"], a[href*="basescan.org/tx/"]').first();
    if (await link.count()) {
      txUrl = await link.getAttribute("href");
      const m = txUrl?.match(/\/tx\/(0x[a-fA-F0-9]{64})/);
      if (m) txHash = m[1];
    }

    return {
      chain: payload.chain || "Ethereum",
      protocol: "ABS Native Bridge",
      action: "Bridge",
      txHashes: txHash ? [txHash] : [],
      txUrls: txUrl ? [txUrl] : []
    };
  } finally {
    await context.close().catch(() => {});
  }
}

