// src/engine/vectors/payloadTampering.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { WebhookSigner } from "../signer";
import { getVectorMeta } from "../utils/remediationCatalog";

export async function runPayloadTamperingVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const meta = getVectorMeta("BODY_TAMPER_CHECK");
  const startTime = Date.now();

  // 1. Sign pristine body
  const validHeaders = WebhookSigner.generateValidHeaders(
    context.provider,
    event.rawBody,
    context.signingSecret
  );

  // 2. Tamper with the amount after signing
  const tamperedPayload = {
    ...event.payload,
    tampered: true,
    data: {
      ...(event.payload.data as Record<string, unknown>),
      amount: 99999999, // Altered financial value
    },
  };

  try {
    const res = await axios.post(context.targetUrl, tamperedPayload, {
      headers: {
        "Content-Type": "application/json",
        ...validHeaders,
      },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    const passed = res.status === 400 || res.status === 401 || res.status === 403;

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: res.status,
      latencyMs,
      errorDetails: passed
        ? null
        : `Endpoint accepted a modified body with an old signature (HTTP ${res.status}). Threat actors can alter event fields (such as amounts or permissions) after signing.`,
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
      errorDetails: `Execution error: ${message}`,
      remediation: "Ensure the webhook route can parse JSON payloads with altered fields without crashing.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}
