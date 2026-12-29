// src/engine/vectors/concurrencyReplay.ts
import axios from "axios";
import { VectorContext, VectorOutput, SyntheticEvent } from "../types";
import { WebhookSigner } from "../signer";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

export async function runConcurrencyReplayVector(
  context: VectorContext,
  event: SyntheticEvent,
  burstSize = 5
): Promise<VectorOutput> {
  const meta = getVectorMeta("CONCURRENT_IDEMPOTENCY");
  const startTime = Date.now();
  const headers = WebhookSigner.generateValidHeaders(
    context.provider,
    event.rawBody,
    context.signingSecret
  );

  try {
    // Dispatch all requests concurrently
    const promises = Array.from({ length: burstSize }).map(() =>
      axios.post(context.targetUrl, event.rawBody, {
        headers: { "Content-Type": "application/json", ...headers },
        timeout: context.timeoutMs || 6000,
        validateStatus: () => true,
      })
    );

    const responses = await Promise.all(promises);
    const latencyMs = Date.now() - startTime;
    const statusCodes = responses.map((r) => r.status);

    // Check for leaked DB/lock errors inside burst responses
    const leaks = responses.flatMap((r) =>
      detectSensitiveLeaks(stringifyResponseBody(r.data))
    );
    const uniqueLeakLabels = Array.from(new Set(leaks.map((l) => l.label)));

    const hasInternalErrors = statusCodes.some((code) => code >= 500);
    const allClean = statusCodes.every((code) => code === 200 || code === 429);
    const passed = !hasInternalErrors && allClean && uniqueLeakLabels.length === 0;

    const reasons: string[] = [];
    if (hasInternalErrors || !allClean) {
      reasons.push(
        `Endpoint produced errors or unexpected statuses during concurrent replays. Response codes: [${statusCodes.join(", ")}].`
      );
    }
    if (uniqueLeakLabels.length > 0) {
      reasons.push(
        `Concurrent responses exposed internal details: ${uniqueLeakLabels.join(", ")}.`
      );
    }

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: statusCodes[0] || null,
      latencyMs,
      errorDetails: passed ? null : reasons.join(" "),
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
      errorDetails: `Concurrency burst failed to dispatch: ${message}`,
      remediation: "Ensure the server can handle concurrent connection pooling under load.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}
