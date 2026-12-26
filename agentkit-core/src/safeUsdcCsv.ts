import { formatUnits, getAddress, isAddress, maxUint256, zeroAddress } from "viem";
import { z } from "zod";

const recipient = z
  .object({
    address: z.string().refine(value => isAddress(value) && value.toLowerCase() !== zeroAddress, {
      message: "Expected a nonzero EVM address with a valid checksum if mixed-case",
    }),
    amount: z.string().regex(/^(0|[1-9]\d{0,71})(\.\d{1,6})?$/, "Expected a decimal USDC amount"),
  })
  .strict();

const batch = z
  .object({
    network: z.enum(["ethereum", "base"]),
    recipients: z.array(recipient).min(1).max(500),
  })
  .strict();

/**
 * Local handoff for a treasury whose Safe, rather than the agent, owns the funds.
 * The two-column import does not encode the network or token. Keep them in the
 * review summary and never embed the recipient list in a URL.
 */
export function prepareSafeUsdcCsv(input: z.input<typeof batch>) {
  const { network, recipients } = batch.parse(input);
  const seen = new Set<string>();
  const lines = ["address,amount"];
  let total = 0n;
  for (const { address, amount } of recipients) {
    const target = getAddress(address);
    if (seen.has(target)) throw new Error("Duplicate recipient");
    seen.add(target);
    const [whole, fraction = ""] = amount.split(".");
    const units = BigInt(whole + fraction.padEnd(6, "0"));
    if (!units || total + units > maxUint256) throw new Error("Invalid USDC amount or total");
    total += units;
    lines.push(target + "," + formatUnits(units, 6));
  }
  return {
    network,
    asset: "USDC" as const,
    count: recipients.length,
    total: formatUnits(total, 6),
    csv: lines.join("\n") + "\n",
    importUrl: "https://www.bitpont.com/treasury/bulk-payments/",
  };
}
