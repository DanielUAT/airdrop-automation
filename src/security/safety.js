import tls from "tls";
import crypto from "crypto";
import { config } from "../config.js";

// --- Domain allowlist: ONLY these domains are allowed to load ---
export const ALLOWLIST_DOMAINS = [
  "portfolio.metamask.io",
  "opensea.io",
  "api.opensea.io",
  "bridge.abstract.xyz",
  "abstract.xyz",
  "app.asterdex.com",
  "etherscan.io",
  "arbiscan.io",
  "basescan.org",
  "lineascan.build"
];

// --- TLS "domain hash pinning": pin fingerprint256 per domain (optional per domain) ---
export const DOMAIN_TLS_PINS = {
  "portfolio.metamask.io": ["DD:30:4E:8F:66:7D:F1:D5:83:BB:FD:15:2E:94:C9:02:50:FB:4C:8D:9F:B9:E1:BB:6F:4F:42:F8:EF:8E:95:62"],
  "opensea.io": ["38:3F:61:19:74:C8:39:04:45:24:86:F8:6F:9A:0D:1A:DE:33:AC:A6:4A:D3:78:42:40:D7:82:68:30:D3:EF:A8"],
  "bridge.abstract.xyz": ["F8:CB:93:51:FC:4E:73:F6:DB:9A:95:0A:B9:4C:9D:E1:68:3C:85:3B:C9:18:1F:E8:C7:75:B8:94:99:39:09:6A"],
  "app.asterdex.com": []
  // You can leave explorers unpinned to reduce maintenance
};

function normalizeFp(fp) {
  return String(fp || "").trim().toUpperCase();
}

export function assertKillSwitch() {
  if (config.KILL_SWITCH) {
    throw new Error("KILL_SWITCH enabled — execution halted.");
  }
}

export function assertAllowlistedUrl(url) {
  const host = new URL(url).hostname;
  if (!ALLOWLIST_DOMAINS.includes(host)) {
    throw new Error(`Blocked navigation to non-allowlisted domain: ${host}`);
  }
}

// Fetch leaf cert fingerprint256 via TLS handshake
export async function fetchTlsFingerprint256(host, port = 443, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: true },
      () => {
        try {
          const cert = socket.getPeerCertificate(true);
          let fp = cert.fingerprint256;

          // fallback if fingerprint256 missing
          if (!fp && cert.raw) {
            const hash = crypto.createHash("sha256").update(cert.raw).digest("hex").toUpperCase();
            fp = hash.match(/.{1,2}/g).join(":");
          }

          socket.end();
          if (!fp) return reject(new Error(`No fingerprint256 for ${host}`));
          resolve(normalizeFp(fp));
        } catch (e) {
          socket.end();
          reject(e);
        }
      }
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      reject(new Error(`TLS fingerprint fetch timeout for ${host}`));
    });
    socket.on("error", reject);
  });
}

export async function assertPinnedDomain(host) {
  const pins = (DOMAIN_TLS_PINS[host] || []).map(normalizeFp).filter(Boolean);
  if (pins.length === 0) return; // pinning is opt-in per domain

  const observed = await fetchTlsFingerprint256(host);
  if (!pins.includes(observed)) {
    throw new Error(`TLS pin mismatch for ${host}\nObserved: ${observed}\nAllowed: ${pins.join(", ")}`);
  }
}

export async function assertAllowlistedAndPinnedUrl(url) {
  assertAllowlistedUrl(url);
  const host = new URL(url).hostname;
  await assertPinnedDomain(host);
}

// Attach guards to the Playwright context (blocks unexpected popups)
export function attachContextGuards(context) {
  context.on("page", p => {
    const u = p.url();

    // Allow MetaMask extension pages
    if (u.startsWith("chrome-extension://")) return;

    // Allow Chrome internal pages that can appear briefly
    if (u.startsWith("chrome://")) return;
    if (u.startsWith("about:blank")) return;

    let host = "";
    try {
      host = new URL(u).hostname;
    } catch {
      // If URL can't be parsed, block it
      throw new Error(`Unexpected popup blocked (unparsable URL): ${u}`);
    }

    if (!ALLOWLIST_DOMAINS.includes(host)) {
      // This will tell you exactly what domain needs allowlisting (if safe)
      throw new Error(`Unexpected popup blocked: ${u} (host=${host})`);
    }
  });
}


// --- MetaMask popup handling (safe by default) ---
export const MM_SELECTORS = {
  CONFIRM: 'button[data-testid="page-container-footer-next"]',
  REJECT:  'button[data-testid="page-container-footer-cancel"]'
};

export async function waitForMetaMaskPopup(context, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    for (const p of context.pages()) {
      const u = p.url();
      if (u.startsWith("chrome-extension://") && (u.includes("notification.html") || u.includes("popup.html"))) {
        return p;
      }
    }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error("MetaMask popup not detected (timeout).");
}

export async function getMetaMaskHeader(mmPage) {
  const h = mmPage.locator("h1, h2").first();
  const txt = (await h.textContent()) || "";
  return txt.toLowerCase();
}

// Block risky approval language
export async function assertSafeMetaMaskApproval(mmPage) {
  const body = ((await mmPage.textContent("body")) || "").toLowerCase();
  const blocked = [
    "unlimited",
    "spending cap",
    "set approval for all",
    "increase allowance",
    "edit permission"
  ];
  for (const b of blocked) {
    if (body.includes(b)) {
      throw new Error(`Blocked risky MetaMask approval phrase detected: "${b}"`);
    }
  }
}

// Confirm only if the popup looks like what we expect.
// Default behavior is safe: if AUTO_CONFIRM_MM=false, you manually click Confirm.
export async function handleMetaMaskConfirmation(mmPage) {
  const header = await getMetaMaskHeader(mmPage);

  const allowedIntents = ["confirm", "swap", "signature request"];
  if (!allowedIntents.some(a => header.includes(a))) {
    throw new Error(`Blocked MetaMask intent header: "${header}"`);
  }

  await assertSafeMetaMaskApproval(mmPage);

  if (!config.AUTO_CONFIRM_MM) {
    // Safety-first: require manual confirmation
    // (The bot pauses so you can click Confirm yourself.)
    await mmPage.bringToFront();
    await mmPage.waitForTimeout(15000);
    return { confirmed: false, reason: "manual_confirm_required" };
  }

  await mmPage.click(MM_SELECTORS.CONFIRM, { timeout: 15000 });
  return { confirmed: true };
}
