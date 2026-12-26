import assert from "node:assert/strict";
import { prepareSafeUsdcCsv } from "../dist/safeUsdcCsv.js";

const address = "0x0000000000000000000000000000000000000001";
const other = "0x0000000000000000000000000000000000000002";
const first = { address, amount: "9007199254.740993" };
const prepare = recipients => prepareSafeUsdcCsv({ network: "base", recipients });

const result = prepare([first, { address: other, amount: "0.000007" }]);
assert.equal(result.csv, `address,amount\n${address},9007199254.740993\n${other},0.000007\n`);
assert.equal(result.total, "9007199254.741");
assert.equal(result.count, 2);
assert.equal(result.network, "base");
assert.equal(result.importUrl, "https://www.bitpont.com/treasury/bulk-payments/");

for (const amount of ["0", "0.0000001", "=2+2", "1e2", "-1", "3,4", "1\n2", "9".repeat(72)]) {
  assert.throws(() => prepare([{ address, amount }]));
}
assert.throws(() => prepare([]));
assert.throws(() => prepare([{ ...first, address: "0x" + "0".repeat(40) }]));
assert.throws(() => prepare([{ ...first, address: "example.eth" }]));
const lower = "0x52908400098527886e0f7030069857d2e4169ee7";
assert.throws(
  () =>
    prepare([
      { ...first, address: lower },
      {
        ...first,
        address: "0x52908400098527886E0F7030069857D2E4169EE7",
      },
    ]),
  /Duplicate/,
);

const rows = Array.from({ length: 501 }, (_, i) => ({
  address: "0x" + (i + 1).toString(16).padStart(40, "0"),
  amount: "0.01",
}));
assert.equal(prepare(rows.slice(0, 500)).total, "5");
assert.throws(() => prepare(rows));
