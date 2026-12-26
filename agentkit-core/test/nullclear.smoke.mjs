/**
 * NullClear smoke test — runs against dist/.
 *
 * Offline by default: verifies action registration, wallet-optional flags,
 * argument validation, request construction (with and without NULLCLEAR_API_KEY),
 * and error formatting using a mocked global fetch.
 *
 * Set NULLCLEAR_SMOKE_LIVE=1 to also query NullClear's zero-cost sample previews.
 */
import assert from "node:assert/strict";

const { Agentkit, getAllAgentkitActions } = await import("../dist/index.js");

const ACTIONS = [
  "nullclear_guard_transaction",
  "nullclear_scan_token",
  "nullclear_inspect_contract",
];

const actions = getAllAgentkitActions();
const byName = (name) => actions.find((a) => a.name === name);

// ── registration ──

for (const name of ACTIONS) {
  const action = byName(name);
  assert.ok(action, `missing ${name}`);
  assert.equal(action.walletOptional, true, `${name} should be walletOptional`);
  assert.equal(action.smartAccountRequired, false, `${name} should not require a smart account`);
  assert.ok(action.description.length > 200, `${name} needs an LLM-usable description`);
  assert.ok(action.argsSchema, `${name} needs an argsSchema`);
}

// ── argument schemas ──

assert.throws(() =>
  byName("nullclear_guard_transaction").argsSchema.parse({
    chain: "invalid-chain",
    to: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  }),
);
const parsedGuard = byName("nullclear_guard_transaction").argsSchema.parse({
  to: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  data: "0x095ea7b3",
});
assert.equal(parsedGuard.chain, "base");

assert.throws(() => byName("nullclear_scan_token").argsSchema.parse({ chain: "base" }));
assert.equal(
  byName("nullclear_scan_token").argsSchema.parse({
    address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  }).chain,
  "base",
);
assert.throws(() => byName("nullclear_inspect_contract").argsSchema.parse({ address: "" }));

// ── mocked dispatch & auth header handling ──

const bare = new Agentkit();
const originalFetch = globalThis.fetch;
const originalApiKey = process.env.NULLCLEAR_API_KEY;
const originalApiUrl = process.env.NULLCLEAR_API_URL;
const calls = [];

try {
  delete process.env.NULLCLEAR_API_KEY;
  process.env.NULLCLEAR_API_URL = "https://api.nullclear.dev/";

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/v1/guard")) {
      return new Response(
        JSON.stringify({
          recommendedAgentAction: "ABORT_DRAINER_APPROVAL",
          warnings: ["UNLIMITED_APPROVAL_DETECTED"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).includes("/v1/scan/base/")) {
      return new Response(
        JSON.stringify({ symbol: "USDC", score: 99, recommendedAgentAction: "EXECUTE_SAFE" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).includes("/v1/inspect/base/")) {
      return new Response(JSON.stringify({ error: "rate limited" }), {
        status: 402,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  // Guard (missing payload returns clear error without calling fetch)
  const missingPayloadOut = await bare.run(byName("nullclear_guard_transaction"), {
    chain: "base",
  });
  assert.match(missingPayloadOut, /provide at least one/);
  assert.equal(calls.length, 0);

  // Guard (no API key)
  const guardOut = JSON.parse(
    await bare.run(byName("nullclear_guard_transaction"), {
      chain: "base",
      to: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      data: "0x095ea7b3",
    }),
  );
  assert.equal(guardOut.recommendedAgentAction, "ABORT_DRAINER_APPROVAL");
  assert.equal(calls[0].url, "https://api.nullclear.dev/v1/guard");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, undefined);

  // Scan (with API key)
  process.env.NULLCLEAR_API_KEY = "nc_live_test_key";
  const scanOut = JSON.parse(
    await bare.run(byName("nullclear_scan_token"), {
      chain: "base",
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    }),
  );
  assert.equal(scanOut.score, 99);
  assert.equal(calls[1].url, "https://api.nullclear.dev/v1/scan/base/0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
  assert.equal(calls[1].init.headers.Authorization, "Bearer nc_live_test_key");

  // Inspect (402 error messaging)
  const inspectOut = await bare.run(byName("nullclear_inspect_contract"), {
    chain: "base",
    address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  });
  assert.match(inspectOut, /HTTP 402/);
  assert.match(inspectOut, /NULLCLEAR_API_KEY/);
} finally {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.NULLCLEAR_API_KEY;
  else process.env.NULLCLEAR_API_KEY = originalApiKey;
  if (originalApiUrl === undefined) delete process.env.NULLCLEAR_API_URL;
  else process.env.NULLCLEAR_API_URL = originalApiUrl;
}

if (process.env.NULLCLEAR_SMOKE_LIVE === "1") {
  const res = await fetch("https://api.nullclear.dev/v1/bazaar/guard?sample=1");
  assert.equal(res.status, 200);
  const sample = await res.json();
  assert.equal(sample.ok, true);
  assert.ok(sample.sample?.recommendedAgentAction);
}

console.log("nullclear.smoke.mjs: OK");
