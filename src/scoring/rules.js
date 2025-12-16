export function inferType(title, summary) {
  const t = `${title} ${summary}`.toLowerCase();
  if (t.includes("claim")) return "claim";
  if (t.includes("points") || t.includes("rewards") || t.includes("season")) return "points";
  if (t.includes("testnet")) return "testnet";
  return "general";
}

export function inferChain(title, summary) {
  const t = `${title} ${summary}`.toLowerCase();
  if (t.includes("solana")) return "Solana";
  if (t.includes("arbitrum")) return "Arbitrum";
  if (t.includes("base")) return "Base";
  if (t.includes("linea")) return "Linea";
  if (t.includes("ethereum") || t.includes("evm")) return "Ethereum";
  return "Unknown";
}
