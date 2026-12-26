import type { ZeroXgaslessSmartAccount } from "@0xgasless/smart-account-sdk";
import { z } from "zod";
import type { AgentkitAction } from "../../agentkit";
import { callNullClear, formatError, formatResult, NullClearChainSchema } from "./client";

const NULLCLEAR_GUARD_PROMPT = `
Runs NullClear's 1-call pre-sign transaction firewall before executing or signing a
transaction or EIP-712 typed-data signature.

Unwraps Multicall3 / Universal Router / Safe calldata, audits EIP-712 Permit / Permit2 /
Seaport signatures, parses Solana wire transactions, runs stateful EVM eth_simulateV1
asset diffs, and scans touched tokens for honeypots or trap taxes.

USAGE
  name : nullclear_guard_transaction
  args :
    • chain (enum, default "base") - base | eth | arbitrum | optimism | polygon | bsc | solana
    • from (string, optional) - caller address (EVM 0x... address)
    • to (string, optional) - target contract address (for EVM transactions)
    • data (string, optional) - hex calldata (for EVM transactions)
    • value (string, optional) - wei value as hex or decimal string, e.g. "0x0"
    • typedData (object, optional) - EIP-712 typed data payload to audit
    • transaction (string, optional) - base64-encoded Solana wire transaction

DECISION LOGIC
  Always inspect recommendedAgentAction before signing:
  • EXECUTE_SAFE           - Safe to proceed
  • CAUTION_HIGH_RISK      - Warn user (high tax, unverified spender, or low liquidity)
  • ABORT_DRAINER_APPROVAL - Hard abort (unlimited approval or drainer signature)
  • ABORT_CRITICAL_TRAP    - Hard abort (honeypot, 100% tax, or blacklisting logic)
  • ABORT_WILL_REVERT      - Hard abort (simulation reverted)

No API key is required for the free tier (10 calls/day/IP). Set NULLCLEAR_API_KEY
for higher limits via a Prepaid Pass.
`;

export const NullClearGuardInput = z
  .object({
    chain: NullClearChainSchema.default("base"),
    from: z.string().optional().describe("Caller EVM address"),
    to: z.string().optional().describe("Target EVM contract address"),
    data: z.string().optional().describe("Hex-encoded EVM calldata"),
    value: z.string().optional().describe("Transaction value in wei (hex or decimal string)"),
    typedData: z
      .record(z.unknown())
      .optional()
      .describe("EIP-712 typedData object to audit (Permit, Permit2, Seaport, etc.)"),
    transaction: z
      .string()
      .optional()
      .describe("Base64-encoded Solana wire transaction (for chain='solana')"),
  })
  .strip()
  .describe("Parameters for NullClear pre-sign transaction firewall");

/**
 * Evaluates a transaction or EIP-712 signature with NullClear `/v1/guard`.
 *
 * @param _wallet - Unused; read-only pre-flight check never touches private keys.
 * @param args - EVM transaction, EIP-712 typedData, or Solana wire transaction payload.
 * @returns Pretty-printed guard verdict JSON (including `recommendedAgentAction`), or an error.
 */
export async function nullclearGuardTransaction(
  _wallet: ZeroXgaslessSmartAccount,
  args: z.infer<typeof NullClearGuardInput>,
): Promise<string> {
  if (!args.to && !args.typedData && !args.transaction) {
    return "NullClear guard failed: provide at least one of 'to', 'typedData', or 'transaction'.";
  }
  try {
    const payload: Record<string, unknown> = { chain: args.chain };
    if (args.from) payload.from = args.from;
    if (args.to) payload.to = args.to;
    if (args.data) payload.data = args.data;
    if (args.value) payload.value = args.value;
    if (args.typedData) payload.typedData = args.typedData;
    if (args.transaction) payload.transaction = args.transaction;

    const result = await callNullClear("/v1/guard", {
      method: "POST",
      body: payload,
    });
    return formatResult(result);
  } catch (error) {
    return formatError("guard", error);
  }
}

/**
 * NullClear pre-sign transaction firewall action.
 */
export class NullClearGuardTransactionAction
  implements AgentkitAction<typeof NullClearGuardInput>
{
  public name = "nullclear_guard_transaction";
  public description = NULLCLEAR_GUARD_PROMPT;
  public argsSchema = NullClearGuardInput;
  public func = nullclearGuardTransaction;
  public walletOptional = true;
  public smartAccountRequired = false;
}
