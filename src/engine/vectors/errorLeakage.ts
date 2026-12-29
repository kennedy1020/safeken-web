// src/engine/vectors/errorLeakage.ts
import axios from "axios";
import { VectorContext, VectorOutput } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

export async function runErrorLeakageVector(
  context: VectorContext
): Promise<VectorOutput> {
  const meta = getVectorMeta("ERROR_INFO_LEAKAGE");
  const startTime = Date.now();

  try {
    // Benign malformed JSON body to observe error handling hygiene
    const res = await axios.post(context.targetUrl, "{invalid_json", {
      headers: {
        "Content-Type": "application/json",
      },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
      transformRequest: [(data) => data], // Send exact malformed string
    });

    const latencyMs = Date.now() - startTime;
    const bodyText = stringifyResponseBody(res.data);
    const leaks = detectSensitiveLeaks(bodyText);
    const crashed = res.status >= 500;
    const passed = !crashed && leaks.length === 0;

    const reasons: string[] = [];
    if (crashed) {
      reasons.push(`Malformed JSON triggered an unhandled HTTP ${res.status} server error.`);
    }
    if (leaks.length > 0) {
      reasons.push(
        `Response exposed sensitive internals: ${leaks
          .map((l) => `${l.label} (${l.redactedMatch})`)
          .join("; ")}.`
      );
    }

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: res.status,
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
      errorDetails: `Execution error: ${message}`,
      remediation: "Ensure malformed request bodies return a clean HTTP 400 or 401 without dropping the connection.",
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

