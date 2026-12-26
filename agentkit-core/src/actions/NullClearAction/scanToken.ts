import type { ZeroXgaslessSmartAccount } from "@0xgasless/smart-account-sdk";
import { z } from "zod";
import type { AgentkitAction } from "../../agentkit";
import { callNullClear, formatError, formatResult, NullClearChainSchema } from "./client";

const NULLCLEAR_SCAN_PROMPT = `
Scans a token contract across Base, Ethereum, Arbitrum, Optimism, Polygon, BSC, or Solana
using NullClear's multi-oracle security consensus.

Reports honeypot status, buy/sell taxes, proxy status, mint/freeze/Token-2022 risks,
trust score, and an explicit recommendedAgentAction (EXECUTE_SAFE, CAUTION_HIGH_RISK, or
ABORT_CRITICAL_TRAP).

USAGE
  name : nullclear_scan_token
  args :
    • chain (enum, default "base") - base | eth | arbitrum | optimism | polygon | bsc | solana
    • address (string, required) - Token contract address (0x... or Solana mint)

Read-only and requires no wallet or API key (10 free calls/day/IP; set NULLCLEAR_API_KEY
for higher limits).
`;

export const NullClearScanInput = z
  .object({
    chain: NullClearChainSchema.default("base"),
    address: z
      .string()
      .min(1, "Token address is required")
      .describe("Token contract address (EVM 0x... or Solana mint address)"),
  })
  .strip()
  .describe("Parameters for NullClear token security scan");

/**
 * Scans a token with NullClear `GET /v1/scan/:chain/:address`.
 *
 * @param _wallet - Unused; read-only scan never touches the wallet.
 * @param args - Target chain and token contract address.
 * @returns Pretty-printed token audit JSON, or an error string.
 */
export async function nullclearScanToken(
  _wallet: ZeroXgaslessSmartAccount,
  args: z.infer<typeof NullClearScanInput>,
): Promise<string> {
  try {
    const chain = encodeURIComponent(args.chain);
    const address = encodeURIComponent(args.address.trim());
    const result = await callNullClear(`/v1/scan/${chain}/${address}`, {
      method: "GET",
    });
    return formatResult(result);
  } catch (error) {
    return formatError("scan", error);
  }
}

/**
 * NullClear token security scan action.
 */
export class NullClearScanTokenAction implements AgentkitAction<typeof NullClearScanInput> {
  public name = "nullclear_scan_token";
  public description = NULLCLEAR_SCAN_PROMPT;
  public argsSchema = NullClearScanInput;
  public func = nullclearScanToken;
  public walletOptional = true;
  public smartAccountRequired = false;
}
