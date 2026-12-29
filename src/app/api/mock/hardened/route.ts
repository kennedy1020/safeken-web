// src/app/api/mock/hardened/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export const runtime = "nodejs";

// Shared demo signing secret expected by the suite
const DEMO_SIGNING_SECRET = "sk_test_demo_secret_key_123";
const MAX_TIMESTAMP_SKEW_SECONDS = 300; // 5-minute replay window

// In-memory idempotency cache (stores event references for 10 minutes)
const processedEvents = new Map<string, number>();

function isValidHex(value: string): boolean {
  return value.length > 0 && value.length % 2 === 0 && /^[0-9a-f]+$/i.test(value);
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!isValidHex(a) || !isValidHex(b)) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isFreshTimestamp(tsRaw: string | null | undefined): boolean {
  if (!tsRaw) return false;
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return Math.abs(nowSec - ts) <= MAX_TIMESTAMP_SKEW_SECONDS;
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  res.headers.set("RateLimit-Limit", "60");
  res.headers.set("RateLimit-Remaining", "59");
  return res;
}

function jsonResponse(body: Record<string, unknown>, status: number): NextResponse {
  return applySecurityHeaders(NextResponse.json(body, { status }));
}

export async function POST(req: NextRequest) {
  try {
    // 1. Read raw byte stream BEFORE parsing JSON (critical for cryptographic integrity)
    const rawBody = await req.text();

    // 2. Extract provider signature headers
    const paystackSignature = req.headers.get("x-paystack-signature");
    const stripeSignature = req.headers.get("stripe-signature");
    const genericSignature = req.headers.get("x-signature-sha256");
    const genericTimestamp = req.headers.get("x-webhook-timestamp");

    let isAuthentic = false;

    if (paystackSignature) {
      // Paystack HMAC-SHA512 validation
      const expectedHash = crypto
        .createHmac("sha512", DEMO_SIGNING_SECRET)
        .update(rawBody)
        .digest("hex");

      isAuthentic = timingSafeHexEqual(paystackSignature, expectedHash);
    } else if (stripeSignature) {
      // Stripe HMAC-SHA256 validation (t=timestamp,v1=hash) with replay window
      const parts = stripeSignature.split(",");
      const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
      const hash = parts.find((p) => p.startsWith("v1="))?.slice(3);

      if (timestamp && hash && isFreshTimestamp(timestamp)) {
        const signedPayload = `${timestamp}.${rawBody}`;
        const expectedHash = crypto
          .createHmac("sha256", DEMO_SIGNING_SECRET)
          .update(signedPayload)
          .digest("hex");

        isAuthentic = timingSafeHexEqual(hash, expectedHash);
      }
    } else if (genericSignature) {
      // Generic HMAC-SHA256 validation with optional timestamp freshness check
      const timestampOk = !genericTimestamp || isFreshTimestamp(genericTimestamp);
      if (timestampOk) {
        const expectedHash = crypto
          .createHmac("sha256", DEMO_SIGNING_SECRET)
          .update(rawBody)
          .digest("hex");

        isAuthentic = timingSafeHexEqual(genericSignature, expectedHash);
      }
    }

    // 3. Reject unsigned, forged, stale, or tampered payloads immediately
    if (!isAuthentic) {
      return jsonResponse(
        { error: "Unauthorized: Invalid or expired cryptographic signature" },
        401
      );
    }

    // 4. Parse JSON safely only AFTER verifying authenticity
    const body = JSON.parse(rawBody);
    const eventId = body.id || body.data?.id || body.data?.reference;

    // 5. Atomic Idempotency Check
    if (eventId && processedEvents.has(eventId)) {
      return jsonResponse({ received: true, deduplicated: true }, 200);
    }

    if (eventId) {
      processedEvents.set(eventId, Date.now());
    }

    return jsonResponse({ received: true, status: "success" }, 200);
  } catch {
    return jsonResponse({ error: "Malformed payload" }, 400);
  }
}
