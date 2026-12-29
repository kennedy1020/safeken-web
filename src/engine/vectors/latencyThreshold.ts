// src/engine/vectors/latencyThreshold.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { WebhookSigner } from "../signer";
import { getVectorMeta } from "../utils/remediationCatalog";

const MAX_LATENCY_THRESHOLD_MS = 2500;

export interface LatencyVectorResult {
  output: VectorOutput;
  responseHeaders: Record<string, unknown>;
}

export async function runLatencyThresholdVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const { output } = await runLatencyThresholdWithHeaders(context, event);
  return output;
}

export async function runLatencyThresholdWithHeaders(
  context: VectorContext,
  event: SyntheticEvent
): Promise<LatencyVectorResult> {
  const meta = getVectorMeta("LATENCY_THRESHOLD");
  const startTime = Date.now();
  const headers = WebhookSigner.generateValidHeaders(
    context.provider,
    event.rawBody,
    context.signingSecret
  );

  try {
    const res = await axios.post(context.targetUrl, event.rawBody, {
      headers: { "Content-Type": "application/json", ...headers },
      timeout: 6000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    const passed = latencyMs <= MAX_LATENCY_THRESHOLD_MS && res.status === 200;

    return {
      output: {
        vectorCode: meta.vectorCode,
        name: meta.name,
        passed,
        httpStatus: res.status,
        latencyMs,
        errorDetails: passed
          ? null
          : `Response latency (${latencyMs}ms) exceeded SLA limit (${MAX_LATENCY_THRESHOLD_MS}ms) or returned HTTP ${res.status}.`,
        remediation: passed ? null : meta.remediation,
        severity: meta.severity,
        category: meta.category,
        standardRef: meta.standardRef,
      },
      responseHeaders: (res.headers || {}) as Record<string, unknown>,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      output: {
        vectorCode: meta.vectorCode,
        name: meta.name,
        passed: false,
        httpStatus: null,
        latencyMs: Date.now() - startTime,
        errorDetails: `Endpoint timed out: ${message}`,
        remediation: meta.remediation,
        severity: meta.severity,
        category: meta.category,
        standardRef: meta.standardRef,
      },
      responseHeaders: {},
    };
  }
}
