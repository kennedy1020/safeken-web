// src/engine/utils/remediationCatalog.ts
import { VectorCategory, VectorSeverity } from "../types";

export interface VectorMeta {
  vectorCode: string;
  name: string;
  severity: VectorSeverity;
  category: VectorCategory;
  weight: number;
  standardRef: string;
  remediation: string;
}

export const SEVERITY_ORDER: Record<VectorSeverity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export const VECTOR_CATALOG: Record<string, VectorMeta> = {
  SIG_VERIFY_REJECTION: {
    vectorCode: "SIG_VERIFY_REJECTION",
    name: "Invalid Signature Rejection",
    severity: "CRITICAL",
    category: "CRYPTO",
    weight: 20,
    standardRef: "OWASP API2:2023 / CWE-345",
    remediation: `1. Read the raw request body BEFORE JSON parsing.
2. Compute the expected HMAC using your provider secret and compare in constant time.
3. Reject invalid signatures immediately with HTTP 401.

Example (Next.js Route Handler):
const rawBody = await req.text();
const sig = req.headers.get("x-signature-sha256") ?? "";
const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
if (!/^[0-9a-f]+$/i.test(sig) || sig.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) {
  return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
}`,
  },
  MISSING_SIGNATURE: {
    vectorCode: "MISSING_SIGNATURE",
    name: "Missing Signature Header Rejection",
    severity: "CRITICAL",
    category: "AUTH",
    weight: 15,
    standardRef: "OWASP API2:2023 / CWE-306",
    remediation: `Never make signature verification conditional (avoid "if (sig) verify(sig)").
Always fail closed when signature headers are absent:

const sig = req.headers.get("x-paystack-signature")
  ?? req.headers.get("stripe-signature")
  ?? req.headers.get("x-signature-sha256");
if (!sig) {
  return NextResponse.json({ error: "Missing signature" }, { status: 401 });
}`,
  },
  BODY_TAMPER_CHECK: {
    vectorCode: "BODY_TAMPER_CHECK",
    name: "Tampered Body Integrity Check",
    severity: "CRITICAL",
    category: "CRYPTO",
    weight: 15,
    standardRef: "OWASP API2:2023 / CWE-354",
    remediation: `Verify HMAC over the exact raw byte stream received on the wire, NOT JSON.stringify(parsedBody).
Re-serializing JSON alters whitespace or key ordering and can bypass or break integrity checks.

// Good:
const rawBody = await req.text();
verifyHmac(rawBody, signatureHeader);
const payload = JSON.parse(rawBody); // Only parse AFTER verification`,
  },
  TIMESTAMP_REPLAY_WINDOW: {
    vectorCode: "TIMESTAMP_REPLAY_WINDOW",
    name: "Stale Timestamp Replay Protection",
    severity: "HIGH",
    category: "REPLAY",
    weight: 8,
    standardRef: "OWASP API2:2023 / CWE-294",
    remediation: `Enforce a strict freshness window (e.g., 5 minutes) on signed timestamps to block replay attacks:

const MAX_SKEW_SECONDS = 300;
const ts = Number(timestampHeader);
if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > MAX_SKEW_SECONDS) {
  return NextResponse.json({ error: "Expired webhook timestamp" }, { status: 401 });
}
// Also persist processed event IDs atomically for providers without timestamps (e.g., Paystack).`,
  },
  CONCURRENT_IDEMPOTENCY: {
    vectorCode: "CONCURRENT_IDEMPOTENCY",
    name: "Concurrent Replay & Idempotency",
    severity: "HIGH",
    category: "REPLAY",
    weight: 8,
    standardRef: "OWASP API4:2023 / CWE-362",
    remediation: `Handle duplicate concurrent deliveries atomically using a unique constraint instead of check-then-insert:

try {
  await prisma.processedWebhook.create({ data: { eventId } });
} catch (err: any) {
  if (err?.code === "P2002") {
    return NextResponse.json({ received: true, deduplicated: true }, { status: 200 });
  }
  throw err;
}`,
  },
  ERROR_INFO_LEAKAGE: {
    vectorCode: "ERROR_INFO_LEAKAGE",
    name: "Error & Secret Information Leakage",
    severity: "HIGH",
    category: "LEAKAGE",
    weight: 8,
    standardRef: "OWASP API8:2023 / CWE-209",
    remediation: `Never return raw exception messages, stack traces, database errors, file paths, or secret prefixes to callers.
Log full diagnostics server-side with secret redaction, and return a generic client error:

catch (err) {
  console.error("[WEBHOOK_ERROR]", { requestId, error: err instanceof Error ? err.name : "UnknownError" });
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}`,
  },
  CORS_POLICY_CHECK: {
    vectorCode: "CORS_POLICY_CHECK",
    name: "CORS Origin & Credential Policy",
    severity: "HIGH",
    category: "CORS",
    weight: 6,
    standardRef: "OWASP API8:2023 / CWE-942",
    remediation: `Do not reflect arbitrary Origin headers or combine "Access-Control-Allow-Origin: *" with "Access-Control-Allow-Credentials: true".
Server-to-server webhook endpoints generally should not expose CORS headers at all.
For browser-facing APIs, validate Origin against an explicit static allowlist.`,
  },
  AI_ENDPOINT_HYGIENE: {
    vectorCode: "AI_ENDPOINT_HYGIENE",
    name: "AI & Unexpected Field Safety Hygiene",
    severity: "HIGH",
    category: "AI_SAFETY",
    weight: 7,
    standardRef: "OWASP LLM01/LLM02 / API3:2023",
    remediation: `Treat all webhook fields and user-supplied text as untrusted data:
1. Validate payloads strictly with a schema (e.g., Zod .strict() or explicit allowlist) before forwarding to any LLM or tool.
2. Never concatenate raw webhook strings into system prompts or tool commands.
3. Keep AI API keys (OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY) server-side only and redact them from error logs/responses.
4. Require explicit human approval or policy checks before AI-triggered state changes (payments, deletions, role updates).`,
  },
  SECURITY_HEADERS_TLS: {
    vectorCode: "SECURITY_HEADERS_TLS",
    name: "Transport TLS & Security Headers",
    severity: "MEDIUM",
    category: "HEADERS",
    weight: 5,
    standardRef: "OWASP API8:2023 / CWE-319",
    remediation: `Enforce HTTPS in production and attach hardened response headers on API/webhook responses:

res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
res.headers.set("X-Content-Type-Options", "nosniff");
res.headers.set("X-Frame-Options", "DENY");
res.headers.set("Cache-Control", "no-store");
// In next.config.ts: set poweredByHeader: false to stop exposing X-Powered-By.`,
  },
  HTTP_METHOD_HYGIENE: {
    vectorCode: "HTTP_METHOD_HYGIENE",
    name: "HTTP Method Restriction",
    severity: "MEDIUM",
    category: "AUTH",
    weight: 3,
    standardRef: "OWASP API8:2023 / CWE-650",
    remediation: `Only expose the HTTP methods the endpoint genuinely needs (typically POST for webhooks).
Reject GET, PUT, DELETE, and PATCH with HTTP 405 Method Not Allowed and an Allow: POST header.`,
  },
  LATENCY_THRESHOLD: {
    vectorCode: "LATENCY_THRESHOLD",
    name: "Execution Latency & Gateway SLA",
    severity: "MEDIUM",
    category: "RESILIENCE",
    weight: 3,
    standardRef: "OWASP API4:2023 / CWE-400",
    remediation: `Acknowledge valid webhooks quickly (under 2500ms) with HTTP 200 and offload slow DB writes, LLM calls, or external API calls to a background queue (e.g., QStash, BullMQ, Inngest, SQS).
This prevents gateway retry storms and resource exhaustion.`,
  },
  RATE_LIMIT_HEADERS: {
    vectorCode: "RATE_LIMIT_HEADERS",
    name: "Rate Limiting Signal Presence",
    severity: "LOW",
    category: "RESILIENCE",
    weight: 2,
    standardRef: "OWASP API4:2023 / CWE-770",
    remediation: `Apply per-IP / per-route rate limiting (e.g., Upstash Ratelimit, Redis token bucket, or WAF/CDN rules) to defend against automated AI-driven scanning and brute-force bursts.
Expose standard headers (RateLimit-Limit, RateLimit-Remaining, Retry-After on HTTP 429) for observability.`,
  },
};

export function getVectorMeta(vectorCode: string): VectorMeta {
  return (
    VECTOR_CATALOG[vectorCode] || {
      vectorCode,
      name: vectorCode,
      severity: "MEDIUM",
      category: "RESILIENCE",
      weight: 5,
      standardRef: "OWASP API Top 10",
      remediation: "Review endpoint authentication, input validation, and error handling.",
    }
  );
}

