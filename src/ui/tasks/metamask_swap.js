import { chromium } from "@playwright/test";
import { config } from "../../config.js";
import { SITES } from "../sites.js";
import { MMSWAP } from "../selectors/metamask_portfolio_swap.js";
import {
  assertKillSwitch,
  attachContextGuards,
  assertAllowlistedAndPinnedUrl
} from "../../security/safety.js";
import { logger } from "../../logger.js";

// Helper: click “close” if a modal/banner is blocking things (safe, optional)
async function tryCloseModals(page) {
  for (const sel of MMSWAP.closeModalButtons) {
    try {
      if (sel.role) {
        const btn = page.getByRole(sel.role, { name: sel.name });
        if (await btn.count()) await btn.first().click({ timeout: 1500 });
      } else if (sel.css) {
        const btn = page.locator(sel.css);
        if (await btn.count()) await btn.first().click({ timeout: 1500 });
      }
    } catch {
      // ignore
    }
  }
}

// Helper: attempt to locate the best amount input
async function findAmountInput(page) {
  for (const c of MMSWAP.amountInputCandidates) {
    const loc = page.locator(c.css);
    const count = await loc.count();
    if (count === 0) continue;

    // Prefer the first visible/interactive one
    for (let i = 0; i < Math.min(count, 5); i++) {
      const el = loc.nth(i);
      try {
        if (await el.isVisible()) return el;
      } catch {}
    }
  }
  throw new Error("Could not find amount input on MetaMask Portfolio Swap page.");
}

// Helper: check wallet is connected. If not, click Connect and stop (manual step)
async function ensureConnected(page) {
  const connect = page.getByRole("button", { name: /connect/i });
  if (await connect.count()) {
    // If button is visible, likely not connected
    if (await connect.first().isVisible()) {
      logger.info("Wallet appears disconnected. Clicking Connect (you may need to approve connection).");
      await connect.first().click({ timeout: 8000 });

      // At this point, MetaMask connection prompt may appear or a wallet picker.
      // We keep it manual: pause briefly.
      await page.waitForTimeout(15000);
    }
  }
}

export async function runMetaMaskSwap(payload) {
  assertKillSwitch();

  const usd = Number(payload.usd || 0);
  if (!usd || usd <= 0) throw new Error("Swap payload.usd must be > 0");
  if (usd > config.MAX_TX_USD) {
    throw new Error(`Swap amount exceeds MAX_TX_USD (${usd} > ${config.MAX_TX_USD})`);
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

  // Safety: allowlist + optional TLS pin
  await assertAllowlistedAndPinnedUrl(SITES.metamaskSwap);

  // Use domcontentloaded so we can start interacting sooner
  await page.goto(SITES.metamaskSwap, { waitUntil: "domcontentloaded" });
  await page.pause();


  // Give the app a moment to hydrate UI
  await page.waitForTimeout(2500);

  // Close any “what’s new” / banners if they appear
  await tryCloseModals(page);

  // Ensure wallet connected (manual if needed)
  await ensureConnected(page);

  // Find the amount input safely
  const amountInput = await findAmountInput(page);

  // Clear + type value
  await amountInput.click({ timeout: 8000 });
  await amountInput.fill(""); // clear
  await amountInput.type(String(usd), { delay: 25 });

  // Some UIs require blur to update quote
  await page.keyboard.press("Tab");
  await page.waitForTimeout(1500);

  // Prefer "Review swap" if present; otherwise "Swap"
  const reviewBtn = page.getByRole("button", { name: /review swap|review/i });
  const swapBtn = page.getByRole("button", { name: /^swap$/i });

  // Only click if enabled
  if (await reviewBtn.count()) {
    const b = reviewBtn.first();
    const disabled = await b.isDisabled().catch(() => false);
    if (disabled) throw new Error("Review Swap button is disabled (check liquidity / token selection).");
    await b.click({ timeout: 15000 });
  } else {
    const b = swapBtn.first();
    const disabled = await b.isDisabled().catch(() => false);
    if (disabled) throw new Error("Swap button is disabled (check liquidity / token selection).");
    await b.click({ timeout: 15000 });
  }

  // Manual-confirm workflow:
  // MetaMask popup appears; for safety we *do not* auto click confirm.
  // Bring the page forward and wait for you to confirm in MetaMask.
  logger.info("Swap submitted. Please CONFIRM in MetaMask popup (manual confirm). Waiting 60 seconds...");
  await page.bringToFront();
  await page.waitForTimeout(60000);

  // Attempt to capture tx hash from any explorer link shown after submission
  let txHash = null;
  let txUrl = null;

  for (const linkSel of MMSWAP.explorerTxLink) {
    const link = page.locator(linkSel).first();
    if (await link.count()) {
      const href = await link.getAttribute("href");
      if (href) {
        txUrl = href;
        const m = href.match(/\/tx\/(0x[a-fA-F0-9]{64})/);
        if (m) txHash = m[1];
      }
      break;
    }
  }

  await context.close();

  return {
    chain: payload.chain || "Ethereum",
    protocol: "MetaMask Portfolio",
    action: "Swap",
    txHashes: txHash ? [txHash] : [],
    txUrls: txUrl ? [txUrl] : []
  };
}
