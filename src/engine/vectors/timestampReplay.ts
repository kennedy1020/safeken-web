// src/engine/vectors/timestampReplay.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { WebhookSigner } from "../signer";
import { getVectorMeta } from "../utils/remediationCatalog";

const STALE_AGE_SECONDS = 900; // 15 minutes old

export async function runTimestampReplayVector(
  context: VectorContext,
  event: SyntheticEvent
): Promise<VectorOutput> {
  const meta = getVectorMeta("TIMESTAMP_REPLAY_WINDOW");
  const startTime = Date.now();

  // Paystack does not include a signed timestamp header in its official webhook spec
  if (context.provider === "PAYSTACK") {
    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed: true,
      httpStatus: null,
      latencyMs: Date.now() - startTime,
      errorDetails: null,
      remediation:
        "Advisory: Paystack webhooks do not carry a signed timestamp header. Mitigate replays using a unique event-ID idempotency table and Paystack IP allowlisting.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }

  const staleEvent = {
    ...event.payload,
    id: `${event.eventId}_stale`,
    data: {
      ...(event.payload.data as Record<string, unknown>),
      id: `${event.eventId}_stale`,
    },
  };
  const staleRawBody = JSON.stringify(staleEvent);
  const expiredHeaders = WebhookSigner.generateExpiredHeaders(
    context.provider,
    staleRawBody,
    context.signingSecret,
    STALE_AGE_SECONDS
  );

  try {
    const res = await axios.post(context.targetUrl, staleRawBody, {
      headers: {
        "Content-Type": "application/json",
        ...expiredHeaders,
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
        : `Endpoint accepted a validly-signed webhook with a stale timestamp (${STALE_AGE_SECONDS}s old) returning HTTP ${res.status}. Captured requests can be replayed indefinitely.`,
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
      remediation: "Ensure timestamp parsing handles Unix epoch integers cleanly without crashing.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

