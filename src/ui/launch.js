import { chromium } from "@playwright/test";
import { config } from "../config.js";
import { attachContextGuards } from "../security/safety.js";

export async function launchChromeWithProfile() {
  if (config.HEADLESS) {
    throw new Error("HEADLESS=true blocks extensions. Set HEADLESS=false.");
  }

  const context = await chromium.launchPersistentContext(config.BROWSER_PROFILE_DIR, {
    headless: false,
    channel: "chrome",

    // Prevent Playwright from disabling extensions (MetaMask needs them)
    ignoreDefaultArgs: [
      "--disable-extensions",
      "--disable-component-extensions-with-background-pages"
    ],

    // Helps persistent profile stability on some Windows setups
    args: [
      "--no-first-run",
      "--no-default-browser-check"
    ]
  });

  attachContextGuards(context);
  return context;
}

