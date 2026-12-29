// src/engine/vectors/missingSignature.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

export async function runMissingSignatureVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const meta = getVectorMeta("MISSING_SIGNATURE");
  const startTime = Date.now();

  try {
    const res = await axios.post(context.targetUrl, event.payload, {
      headers: { "Content-Type": "application/json" },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    const passed = res.status === 400 || res.status === 401 || res.status === 403;
    const leaks = detectSensitiveLeaks(stringifyResponseBody(res.data));

    const details = passed
      ? leaks.length > 0
        ? `Missing signature was rejected (HTTP ${res.status}), but response leaked: ${leaks.map((l) => l.label).join(", ")}.`
        : null
      : `Endpoint accepted an unsigned request with NO signature header (HTTP ${res.status}). Threat actors or automated scanners can forge arbitrary events without knowing your secret.`;

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed: passed && leaks.length === 0,
      httpStatus: res.status,
      latencyMs,
      errorDetails: details,
      remediation: passed && leaks.length === 0 ? null : meta.remediation,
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
      errorDetails: `Network or connection failure: ${message}`,
      remediation: "Verify that the endpoint is reachable and public DNS resolves correctly.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

