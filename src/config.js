import "dotenv/config";

export const config = {
  DB_PATH: process.env.DB_PATH || "./airdrop.db",

  RSS_FEEDS: (process.env.RSS_FEEDS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean),

  HEADLESS: (process.env.HEADLESS || "false") === "true",
  BROWSER_PROFILE_DIR: process.env.BROWSER_PROFILE_DIR || "./profiles/walletA",

  RPC_ETH: process.env.RPC_ETH || "",
  RPC_ARBITRUM: process.env.RPC_ARBITRUM || "",
  RPC_BASE: process.env.RPC_BASE || "",

  ETH_PRICE_USD: Number(process.env.ETH_PRICE_USD || 0),

  KILL_SWITCH: (process.env.KILL_SWITCH || "false") === "true",
  AUTO_CONFIRM_MM: (process.env.AUTO_CONFIRM_MM || "false") === "true",

  MAX_DAILY_TX: Number(process.env.MAX_DAILY_TX || 12),
  MAX_TX_USD: Number(process.env.MAX_TX_USD || 300),
  MAX_GAS_GWEI: Number(process.env.MAX_GAS_GWEI || 60)
};
