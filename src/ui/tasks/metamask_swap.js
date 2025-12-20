// src/ui/tasks/metamask_swap.js
// MetaMask Portfolio Swap task (manual-confirm friendly, no private keys)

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
 * Find the USD amount input on MetaMask Portfolio Swap.
 * Uses accessibility-first selectors, then safe fallbacks.
 */
async function findSwapAmountInput(page) {
  // Most stable: ARIA-labeled textbox/spinbutton
  const roleCandidates = [
    page.getByRole("textbox", { name: /you pay|amount|pay/i }).first(),
    page.getByRole("spinbutton", { name: /you pay|amount|pay/i }).first()
  ];

  for (const loc of roleCandidates) {
    try {
      if (await loc.count() && await loc.isVisible()) return loc;
    } catch {}
  }

  // Fallbacks: common decimal inputs
  const cssCandidates = [
    '[data-testid*="amount"] input',
    '[data-testid*="from"] input',
    'input[inputmode="decimal"]',
    'input[type="text"][inputmode="decimal"]',
    'input[placeholder="0"]',
    'input[placeholder*="0"]',
    'input[type="number"]',
    'input[type="text"]'
  ];

  for (const sel of cssCandidates) {
    const loc = page.locator(sel).first();
    try {
      if (await loc.count() && await loc.isVisible()) return loc;
    } catch {}
  }

  throw new Error("Could not find amount input on MetaMask Portfolio Swap page.");
}

/**
 * Ensure we are on the Swap screen (Portfolio can open on other tabs).
 */
async function ensureSwapView(page) {
  // If already on a /swap route, do nothing
  try {
    const u = new URL(page.url());
    if (u.pathname.toLowerCase().includes("swap")) return;
  } catch {}

  // Click the Swap nav item if present
  const swapLink = page.getByRole("link", { name: /^swap$/i }).first();
  if (await swapLink.count()) {
    await swapLink.click({ timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1500);
  }
}

/**
 * Connect wallet if Portfolio shows a Connect button.
 * Manual confirm: leaves time for you to approve in MetaMask.
 */
async function connectWalletIfNeeded(page) {
  const connectBtn = page.getByRole("button", { name: /connect wallet|connect/i }).first();
  if (await connectBtn.count() && await connectBtn.isVisible()) {
    await connectBtn.click({ timeout: 15000 }).catch(() => {});

    // Wallet picker modal may appear
    const mmChoice = page.getByRole("button", { name: /metamask/i }).first();
    if (await mmChoice.count() && await mmChoice.isVisible()) {
      await mmChoice.click({ timeout: 15000 }).catch(() => {});
    }

    // Manual approval time window
    await page.bringToFront();
    await page.waitForTimeout(12000);
  }
}

export async function runMetaMaskSwap(payload) {
  assertKillSwitch();

  const usd = Number(payload.usd || 0);
  if (!usd || usd <= 0) throw new Error("Swap payload.usd must be > 0");
  if (usd > config.MAX_TX_USD) throw new Error("Swap amount exceeds MAX_TX_USD");

  const context = await launchChromeWithProfile();

  try {
    const page = await context.newPage();

    // Safety: allowlist + (optional) TLS pin check
    // Use your SITES constant if it points to Portfolio Swap; otherwise default to Portfolio root.
    const targetUrl = SITES?.metamaskSwap || "https://portfolio.metamask.io";
    await assertAllowlistedAndPinnedUrl(targetUrl);

    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });

    // Portfolio sometimes lands on a non-swap screen
    await ensureSwapView(page);

    // Ensure wallet is connected (manual-friendly)
    await connectWalletIfNeeded(page);

    // Verify we’re at least on Portfolio
    logger.info(`MetaMask Portfolio loaded: ${page.url()}`);

    // Find and fill amount
    const amountInput = await findSwapAmountInput(page);

    await amountInput.click({ timeout: 15000 });
    await amountInput.fill("");
    await amountInput.type(String(usd), { delay: 30 });
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1000);

    // Click Review / Swap (text varies)
    const reviewOrSwap = page.getByRole("button", { name: /review|swap/i }).first();
    if (!(await reviewOrSwap.count())) {
      throw new Error("Could not find Review/Swap button on MetaMask Portfolio.");
    }

    await reviewOrSwap.click({ timeout: 15000 });

    // MetaMask confirm popup
    const mm = await waitForMetaMaskPopup(context, 30000);
    await handleMetaMaskConfirmation(mm);

    logger.info(`MetaMask swap initiated for ~$${usd}.`);

    // Give the UI time to update (optional)
    await page.waitForTimeout(5000);

    // TODO: capture tx hash if Portfolio surfaces an explorer link (optional)
    return {
      chain: payload.chain || "Ethereum",
      protocol: "MetaMask Portfolio",
      action: "Swap",
      txHashes: [],
      txUrls: []
    };
  } finally {
    await context.close().catch(() => {});
  }
}
