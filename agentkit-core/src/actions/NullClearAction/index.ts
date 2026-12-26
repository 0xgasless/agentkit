import { NullClearGuardTransactionAction } from "./guardTransaction";
import { NullClearInspectContractAction } from "./inspectContract";
import { NullClearScanTokenAction } from "./scanToken";

export { NullClearGuardTransactionAction } from "./guardTransaction";
export { NullClearInspectContractAction } from "./inspectContract";
export { NullClearScanTokenAction } from "./scanToken";
export { NULLCLEAR_CHAINS, type NullClearChain } from "./client";

/**
 * NullClear — Non-custodial 7-chain pre-sign transaction firewall, token scanner,
 * and proxy/bytecode inspector.
 *
 * All actions are read-only and never touch private keys. Works keyless on the
 * free tier (10 calls/day/IP) or with an optional `NULLCLEAR_API_KEY` Prepaid Pass.
 */
export const NULLCLEAR_ACTIONS = [
  new NullClearGuardTransactionAction(),
  new NullClearScanTokenAction(),
  new NullClearInspectContractAction(),
];
