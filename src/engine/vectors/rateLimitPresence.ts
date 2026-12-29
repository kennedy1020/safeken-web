// src/engine/vectors/rateLimitPresence.ts
import { VectorOutput } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";

export interface PassiveRateLimitObservation {
  httpStatus: number | null;
  headers: Record<string, unknown>;
}

const RATE_LIMIT_HEADER_KEYS = [
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "ratelimit-limit",
  "ratelimit-remaining",
  "ratelimit-policy",
  "retry-after",
];

/**
 * Passively inspects headers from an existing benign request (no traffic flooding)
 * to check for rate-limiting controls or observability headers.
 */
export function evaluateRateLimitPresence(
  observation: PassiveRateLimitObservation
): VectorOutput {
  const meta = getVectorMeta("RATE_LIMIT_HEADERS");
  const lowerHeaders = Object.keys(observation.headers || {}).map((k) => k.toLowerCase());
  const foundHeaders = RATE_LIMIT_HEADER_KEYS.filter((key) => lowerHeaders.includes(key));
  const hasRateLimit = observation.httpStatus === 429 || foundHeaders.length > 0;

  return {
    vectorCode: meta.vectorCode,
    name: meta.name,
    passed: hasRateLimit,
    httpStatus: observation.httpStatus,
    latencyMs: 0,
    errorDetails: hasRateLimit
      ? null
      : "No rate-limiting headers (RateLimit-Limit, X-RateLimit-Limit, Retry-After) were observed on responses. Without rate limits, automated AI bots can probe or exhaust the endpoint cheaply.",
    remediation: hasRateLimit ? null : meta.remediation,
    severity: meta.severity,
    category: meta.category,
    standardRef: meta.standardRef,
  };
}

