import type { ZeroXgaslessSmartAccount } from "@0xgasless/smart-account-sdk";
import { z } from "zod";
import type { AgentkitAction } from "../../agentkit";
import { callNullClear, formatError, formatResult, NullClearChainSchema } from "./client";

const NULLCLEAR_INSPECT_PROMPT = `
Inspects a smart contract's bytecode, proxy implementation, and ABI using NullClear.

Reads EIP-1967, EIP-1822, Beacon, Diamond, and Safe proxies, fetches Sourcify v2 ABI
selectors, and flags risky bytecode opcodes (such as SELFDESTRUCT or DELEGATECALL) before
your agent interacts with an unfamiliar contract.

USAGE
  name : nullclear_inspect_contract
  args :
    • chain (enum, default "base") - base | eth | arbitrum | optimism | polygon | bsc | solana
    • address (string, required) - Contract address to inspect

Read-only and requires no wallet or API key (10 free calls/day/IP; set NULLCLEAR_API_KEY
for higher limits).
`;

export const NullClearInspectInput = z
  .object({
    chain: NullClearChainSchema.default("base"),
    address: z
      .string()
      .min(1, "Contract address is required")
      .describe("Contract address to inspect"),
  })
  .strip()
  .describe("Parameters for NullClear contract and proxy inspection");

/**
 * Inspects a smart contract with NullClear `GET /v1/inspect/:chain/:address`.
 *
 * @param _wallet - Unused; read-only inspection never touches the wallet.
 * @param args - Target chain and contract address.
 * @returns Pretty-printed contract inspection JSON, or an error string.
 */
export async function nullclearInspectContract(
  _wallet: ZeroXgaslessSmartAccount,
  args: z.infer<typeof NullClearInspectInput>,
): Promise<string> {
  try {
    const chain = encodeURIComponent(args.chain);
    const address = encodeURIComponent(args.address.trim());
    const result = await callNullClear(`/v1/inspect/${chain}/${address}`, {
      method: "GET",
    });
    return formatResult(result);
  } catch (error) {
    return formatError("inspect", error);
  }
}

/**
 * NullClear contract & proxy inspection action.
 */
export class NullClearInspectContractAction
  implements AgentkitAction<typeof NullClearInspectInput>
{
  public name = "nullclear_inspect_contract";
  public description = NULLCLEAR_INSPECT_PROMPT;
  public argsSchema = NullClearInspectInput;
  public func = nullclearInspectContract;
  public walletOptional = true;
  public smartAccountRequired = false;
}
