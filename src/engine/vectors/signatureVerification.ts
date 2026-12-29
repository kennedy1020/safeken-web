// src/engine/vectors/signatureVerification.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { WebhookSigner } from "../signer";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

export async function runSignatureVerificationVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const meta = getVectorMeta("SIG_VERIFY_REJECTION");
  const startTime = Date.now();
  const invalidHeaders = WebhookSigner.generateInvalidHeaders(context.provider);

  try {
    const res = await axios.post(context.targetUrl, event.payload, {
      headers: {
        "Content-Type": "application/json",
        ...invalidHeaders,
      },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    // Secure endpoints MUST reject invalid signatures with 400, 401, or 403
    const statusOk = res.status === 400 || res.status === 401 || res.status === 403;
    const leaks = detectSensitiveLeaks(stringifyResponseBody(res.data));
    const passed = statusOk && leaks.length === 0;

    const details = !statusOk
      ? `Endpoint accepted an invalid signature with HTTP ${res.status}. Expected HTTP 400, 401, or 403.`
      : leaks.length > 0
      ? `Invalid signature was rejected (HTTP ${res.status}), but error response leaked: ${leaks.map((l) => `${l.label} (${l.redactedMatch})`).join("; ")}.`
      : null;

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: res.status,
      latencyMs,
      errorDetails: details,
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
      errorDetails: `Network or connection failure: ${message}`,
      remediation: "Verify that the endpoint is reachable and public DNS resolves correctly.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}
