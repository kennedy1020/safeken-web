// src/engine/vectors/httpMethodHygiene.ts
import axios from "axios";
import { VectorContext, VectorOutput } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";
import { detectSensitiveLeaks, stringifyResponseBody } from "../utils/leakDetector";

const ALLOWED_REJECTION_STATUSES = new Set([400, 401, 403, 404, 405, 501]);

export async function runHttpMethodHygieneVector(
  context: VectorContext
): Promise<VectorOutput> {
  const meta = getVectorMeta("HTTP_METHOD_HYGIENE");
  const startTime = Date.now();

  try {
    const [getRes, putRes] = await Promise.all([
      axios.get(context.targetUrl, {
        timeout: context.timeoutMs || 5000,
        validateStatus: () => true,
      }),
      axios.put(
        context.targetUrl,
        { test: "safeken_method_check" },
        {
          headers: { "Content-Type": "application/json" },
          timeout: context.timeoutMs || 5000,
          validateStatus: () => true,
        }
      ),
    ]);

    const latencyMs = Date.now() - startTime;
    const issues: string[] = [];

    if (!ALLOWED_REJECTION_STATUSES.has(getRes.status)) {
      issues.push(`Unexpected HTTP ${getRes.status} response to GET on webhook endpoint (expected 405/404/401/403).`);
    }
    if (!ALLOWED_REJECTION_STATUSES.has(putRes.status)) {
      issues.push(`Unexpected HTTP ${putRes.status} response to PUT on webhook endpoint (expected 405/404/401/403).`);
    }

    const leaks = [
      ...detectSensitiveLeaks(stringifyResponseBody(getRes.data)),
      ...detectSensitiveLeaks(stringifyResponseBody(putRes.data)),
    ];
    if (leaks.length > 0) {
      issues.push(
        `Unexpected method response leaked sensitive info: ${leaks.map((l) => l.label).join(", ")}.`
      );
    }

    const passed = issues.length === 0;

    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed,
      httpStatus: getRes.status,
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
      errorDetails: `Method hygiene check failed: ${message}`,
      remediation: meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

