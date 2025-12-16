import { ethers } from "ethers";
import { config } from "../config.js";
import { rowsMissingGas, updateTradeGasByTxHash } from "../db/index.js";

const RPCS = {
  Ethereum: config.RPC_ETH,
  Arbitrum: config.RPC_ARBITRUM,
  Base: config.RPC_BASE
};

function gwei(bi) { return Number(ethers.formatUnits(bi, "gwei")); }
function eth(bi)  { return Number(ethers.formatEther(bi)); }

for (const r of rowsMissingGas(200)) {
  const rpc = RPCS[r.chain];
  if (!rpc) continue;

  const provider = new ethers.JsonRpcProvider(rpc);
  const receipt = await provider.getTransactionReceipt(r.tx_hash);
  if (!receipt) continue;

  const gasUsed = receipt.gasUsed; // bigint
  const gasPrice = receipt.effectiveGasPrice ?? receipt.gasPrice; // bigint

  const feeWei = gasUsed * gasPrice;
  const feeNative = eth(feeWei);

  const feeUsd = config.ETH_PRICE_USD ? feeNative * config.ETH_PRICE_USD : null;

  updateTradeGasByTxHash(r.tx_hash, {
    gas_used: Number(gasUsed),
    gas_price_gwei: gwei(gasPrice),
    gas_fee_native: feeNative,
    gas_fee_usd: feeUsd
  });
}

console.log("Gas hydration complete.");
