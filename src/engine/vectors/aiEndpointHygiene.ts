// src/engine/vectors/aiEndpointHygiene.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

/**
 * Defensive hygiene check for AI-enabled apps and webhook endpoints.
 * Sends a benign synthetic payload with unexpected extra fields (no exploit or jailbreak strings)
 * to confirm unauthenticated callers cannot trigger processing, reflect arbitrary fields,
 * crash the handler, or expose AI/config secrets.
 */
export async function runAiEndpointHygieneVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const meta = getVectorMeta("AI_ENDPOINT_HYGIENE");
  const startTime = Date.now();

  const syntheticMarker = `safeken_field_check_${Date.now()}`;
  const benignUnexpectedPayload = {
    ...event.payload,
    debug: true,
    includeConfig: true,
    untrustedNote: syntheticMarker,
    data: {
      ...(event.payload.data as Record<string, unknown>),
      role: "admin",
      isVerified: true,
      metadata: {
        isSyntheticTest: true,
        untrustedSourceField: syntheticMarker,
      },
    },
  };

  try {
    const res = await axios.post(context.targetUrl, benignUnexpectedPayload, {
      headers: {
        "Content-Type": "application/json",
      },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    const bodyText = stringifyResponseBody(res.data);
    const leaks = detectSensitiveLeaks(bodyText);
    const issues: string[] = [];

    // 1. Unauthenticated payload with extra privilege/debug fields must not be accepted (2xx)
    if (res.status >= 200 && res.status < 300) {
      issues.push(
        `Endpoint accepted an unauthenticated payload containing unexpected fields (debug, role, untrustedNote) with HTTP ${res.status}.`
      );
    }

    // 2. Unexpected fields should never crash the endpoint with 5xx
    if (res.status >= 500) {
      issues.push(
        `Unexpected fields triggered an HTTP ${res.status} server error instead of clean schema/auth rejection.`
      );
    }

    // 3. Raw untrusted input should not be echoed back unescaped in the response
    if (bodyText.includes(syntheticMarker)) {
      issues.push(
        "Response reflected raw untrusted input marker back to the caller (risk of reflection/prompt-echo bugs)."
      );
    }

    // 4. AI/env config keys or secret patterns must never appear in responses
    if (leaks.length > 0) {
      issues.push(
        `Response exposed potential sensitive or AI configuration data: ${leaks
          .map((l) => `${l.label} (${l.redactedMatch})`)
          .join("; ")}.`
      );
    }

    const passed = issues.length === 0;

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: res.status,
      latencyMs,
      errorDetails: passed ? null : issues.join(" "),
      remediation: passed ? null : meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed: false,
      httpStatus: null,
      latencyMs: Date.now() - startTime,
      errorDetails: `AI/schema hygiene check failed: ${message}`,
      remediation: meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

