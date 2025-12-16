import { fetchTlsFingerprint256 } from "../src/security/safety.js";

const targets = [
  "portfolio.metamask.io",
  "opensea.io",
  "bridge.abstract.xyz",
  "app.asterdex.com"
];

for (const host of targets) {
  try {
    const fp = await fetchTlsFingerprint256(host);
    console.log(`${host} = ${fp}`);
  } catch (e) {
    console.log(`${host} ERROR: ${e.message}`);
  }
}
