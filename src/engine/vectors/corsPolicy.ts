// src/engine/vectors/corsPolicy.ts
import axios from "axios";
import { VectorContext, VectorOutput } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";

const AUDIT_ORIGIN = "https://untrusted-audit-check.example";

export async function runCorsPolicyVector(
  context: VectorContext
): Promise<VectorOutput> {
  const meta = getVectorMeta("CORS_POLICY_CHECK");
  const startTime = Date.now();

  try {
    const res = await axios.options(context.targetUrl, {
      headers: {
        Origin: AUDIT_ORIGIN,
        "Access-Control-Request-Method": "POST",
      },
      timeout: context.timeoutMs || 5000,
      validateStatus: () => true,
    });

    const latencyMs = Date.now() - startTime;
    const allowOrigin = String(res.headers["access-control-allow-origin"] || "").trim();
    const allowCreds = String(res.headers["access-control-allow-credentials"] || "")
      .trim()
      .toLowerCase();

    const issues: string[] = [];

    if (allowOrigin === AUDIT_ORIGIN) {
      issues.push(
        `Endpoint blindly reflected an untrusted Origin header ('${AUDIT_ORIGIN}') in Access-Control-Allow-Origin.`
      );
    }

    if (allowOrigin === "*" && allowCreds === "true") {
      issues.push(
        "Misconfigured CORS: wildcard Access-Control-Allow-Origin '*' combined with Access-Control-Allow-Credentials: true."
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
      errorDetails: `CORS preflight check failed: ${message}`,
      remediation: meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

