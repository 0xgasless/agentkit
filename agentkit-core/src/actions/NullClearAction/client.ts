import { z } from "zod";

/**
 * Supported blockchain identifiers for NullClear forensic endpoints.
 */
export const NULLCLEAR_CHAINS = [
  "base",
  "eth",
  "arbitrum",
  "optimism",
  "polygon",
  "bsc",
  "solana",
] as const;

export const NullClearChainSchema = z
  .enum(NULLCLEAR_CHAINS)
  .describe("Target chain: base, eth, arbitrum, optimism, polygon, bsc, or solana");

export type NullClearChain = z.infer<typeof NullClearChainSchema>;

const DEFAULT_BASE_URL = "https://api.nullclear.dev";
const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Resolves the NullClear API base URL from `NULLCLEAR_API_URL`, stripping trailing slashes.
 *
 * @returns Normalized base URL (defaults to `https://api.nullclear.dev`).
 */
export function getNullClearBaseUrl(): string {
  const raw = process.env.NULLCLEAR_API_URL?.trim();
  if (!raw) return DEFAULT_BASE_URL;
  return raw.replace(/\/+$/, "");
}

/**
 * Builds request headers for NullClear endpoints.
 *
 * Zero-key free tier (10 calls/day/IP) works with no headers. When
 * `NULLCLEAR_API_KEY` is set (e.g. an `nc_live_...` Prepaid Pass key), it is
 * sent as a Bearer token.
 *
 * @param hasBody - Whether the request includes a JSON body.
 * @returns Standard HTTP headers record.
 */
export function buildNullClearHeaders(hasBody: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }
  const apiKey = process.env.NULLCLEAR_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

/**
 * Calls a NullClear HTTP endpoint and returns parsed JSON text or a clear error string.
 *
 * @param path - Route path starting with `/`, e.g. `/v1/guard`.
 * @param init - Request method and optional JSON body.
 * @returns Parsed response object.
 * @throws With a concise, actionable error message on non-2xx responses or network errors.
 */
export async function callNullClear<T = Record<string, unknown>>(
  path: string,
  init: { method: "GET" | "POST"; body?: Record<string, unknown> },
): Promise<T> {
  const url = `${getNullClearBaseUrl()}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: init.method,
      headers: buildNullClearHeaders(init.method === "POST"),
      body: init.method === "POST" ? JSON.stringify(init.body ?? {}) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }

    if (!response.ok) {
      if (response.status === 402) {
        throw new Error(
          `NullClear returned HTTP 402 (free tier limit reached or paid endpoint). Set NULLCLEAR_API_KEY with an nc_live_... pass from https://api.nullclear.dev/v1/pass/buy. Details: ${JSON.stringify(parsed)}`,
        );
      }
      const message =
        typeof parsed === "object" && parsed !== null && "error" in parsed
          ? String((parsed as { error?: unknown }).error)
          : `HTTP ${response.status} ${response.statusText}`;
      throw new Error(`NullClear request failed (${response.status}): ${message}`);
    }

    return parsed as T;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Pretty-prints a NullClear JSON response for LLM consumption.
 *
 * @param value - Serializable response payload.
 * @returns Pretty-printed JSON string.
 */
export function formatResult(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/**
 * Formats an error thrown by a NullClear action into a single readable message.
 *
 * @param verb - Action name prefix (e.g. `guard`, `scan`, `inspect`).
 * @param error - Unknown thrown value.
 * @returns Actionable error string.
 */
export function formatError(verb: string, error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return `NullClear ${verb} failed: request timed out after ${DEFAULT_TIMEOUT_MS}ms`;
    }
    return `NullClear ${verb} failed: ${error.message}`;
  }
  return `NullClear ${verb} failed: ${String(error)}`;
}
