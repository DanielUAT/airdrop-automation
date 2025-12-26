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

async function dismissCommonBanners(page) {
  // Best-effort: close cookie/modals that block clicks
  const closeButtons = [
    page.getByRole("button", { name: /close|dismiss|got it|ok|okay|accept/i }).first(),
    page.locator('button[aria-label="Close"]').first()
  ];
  for (const b of closeButtons) {
    try {
      if (await b.count() && await b.isVisible()) await b.click({ timeout: 2000 }).catch(() => {});
    } catch {}
  }
}

async function ensureOnSwapRoute(page) {
  // Go straight to /swap (most reliable)
  await page.goto("https://portfolio.metamask.io/swap", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
}

async function connectWalletIfNeeded(page, context) {
  const connectBtn = page.getByRole("button", { name: /connect wallet/i }).first();
  if (await connectBtn.count().catch(() => 0) && await connectBtn.isVisible().catch(() => false)) {
    await connectBtn.click({ timeout: 15000 }).catch(() => {});

    // Wallet picker modal may appear
    const mmChoice = page.getByRole("button", { name: /metamask/i }).first();
    if (await mmChoice.count().catch(() => 0) && await mmChoice.isVisible().catch(() => false)) {
      await mmChoice.click({ timeout: 15000 }).catch(() => {});
    }

    // If MetaMask shows a connect approval popup, handle it (manual-friendly)
    try {
      const mm = await waitForMetaMaskPopup(context, 15000);
      await handleMetaMaskConfirmation(mm); // in manual mode, it brings popup front + waits
    } catch {
      // Not always shown; ignore
    }

    await page.waitForTimeout(1500);
  }
}

async function findSwapAmountInput(page) {
  // Wait for swap UI to render a usable input
  const candidates = [
    // ARIA labeled inputs (best)
    page.getByRole("textbox", { name: /you pay|amount|pay/i }).first(),
    page.getByRole("spinbutton", { name: /you pay|amount|pay/i }).first(),

    // Common decimal/text inputs
    page.locator('input[inputmode="decimal"]').first(),
    page.locator('input[type="text"][inputmode="decimal"]').first(),
    page.locator('input[placeholder="0"]').first(),
    page.locator('input[placeholder*="0"]').first()
  ];

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    for (const loc of candidates) {
      try {
        if (await loc.count() && await loc.isVisible()) return loc;
      } catch {}
    }
    await page.waitForTimeout(250);
  }

  // Debug evidence (super helpful when it fails)
  const snap = `debug/metamask_swap_${Date.now()}.png`;
  await page.screenshot({ path: snap, fullPage: true }).catch(() => {});
  throw new Error(`Could not find amount input on MetaMask Portfolio Swap page. Screenshot: ${snap}`);
}

export async function runMetaMaskSwap(payload) {
  assertKillSwitch();

  const usd = Number(payload.usd || 0);
  if (!usd || usd <= 0) throw new Error("Swap payload.usd must be > 0");
  if (usd > config.MAX_TX_USD) throw new Error("Swap amount exceeds MAX_TX_USD");

  const context = await launchChromeWithProfile();

  try {
    const page = await context.newPage();

    // Always pin/allowlist the host we’ll use
    const targetUrl = SITES?.metamaskSwap || "https://portfolio.metamask.io/swap";
    await assertAllowlistedAndPinnedUrl(targetUrl);

    // Force swap route
    await ensureOnSwapRoute(page);

    await dismissCommonBanners(page);

    // Ensure wallet is connected (this is what makes the amount box reliably appear)
    await connectWalletIfNeeded(page, context);

    await dismissCommonBanners(page);

    logger.info(`MetaMask Portfolio Swap loaded: ${page.url()}`);

    // Fill amount
    const amountInput = await findSwapAmountInput(page);
    await amountInput.click({ timeout: 15000 });
    await amountInput.fill("");
    await amountInput.type(String(usd), { delay: 25 });
    await page.keyboard.press("Tab");
    await page.waitForTimeout(800);

    // Click Review / Swap (text varies)
    const reviewOrSwap = page.getByRole("button", { name: /review|swap/i }).first();
    if (!(await reviewOrSwap.count().catch(() => 0))) {
      const snap = `debug/metamask_swap_nobutton_${Date.now()}.png`;
      await page.screenshot({ path: snap, fullPage: true }).catch(() => {});
      throw new Error(`Could not find Review/Swap button. Screenshot: ${snap}`);
    }

    await reviewOrSwap.click({ timeout: 15000 });

    // MetaMask confirm popup (manual-friendly)
    const mm = await waitForMetaMaskPopup(context, 30000);
    await handleMetaMaskConfirmation(mm);

    logger.info(`MetaMask swap initiated for ~$${usd}.`);

    await page.waitForTimeout(3000);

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
