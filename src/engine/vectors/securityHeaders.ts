// src/engine/vectors/securityHeaders.ts
import axios from "axios";
import { VectorContext, VectorOutput } from "../types";
import { getVectorMeta } from "../utils/remediationCatalog";

export async function runSecurityHeadersVector(
  context: VectorContext
): Promise<VectorOutput> {
  const meta = getVectorMeta("SECURITY_HEADERS_TLS");
  const startTime = Date.now();

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(context.targetUrl);
  } catch {
    return {
      vectorCode: meta.vectorCode,
      name: meta.name,
      passed: false,
      httpStatus: null,
      latencyMs: 0,
      errorDetails: "Invalid target URL provided.",
      remediation: meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }

  const isLocal =
    parsedUrl.hostname === "localhost" ||
    parsedUrl.hostname === "127.0.0.1" ||
    parsedUrl.hostname === "::1" ||
    parsedUrl.hostname === "[::1]";
  const isHttps = parsedUrl.protocol === "https:";

  try {
    const res = await axios.post(
      context.targetUrl,
      { ping: "safeken_header_check" },
      {
        headers: { "Content-Type": "application/json" },
        timeout: context.timeoutMs || 5000,
        validateStatus: () => true,
      }
    );

    const latencyMs = Date.now() - startTime;
    const issues: string[] = [];

    if (!isHttps && !isLocal) {
      issues.push("Endpoint uses unencrypted HTTP instead of HTTPS (exposes secrets and payloads in transit).");
    }

    const xcto = String(res.headers["x-content-type-options"] || "").toLowerCase();
    if (!xcto.includes("nosniff")) {
      issues.push("Missing 'X-Content-Type-Options: nosniff' header.");
    }

    const cacheControl = String(res.headers["cache-control"] || "").toLowerCase();
    if (!cacheControl.includes("no-store")) {
      issues.push("Missing 'Cache-Control: no-store' header on sensitive API/webhook response.");
    }

    if (isHttps) {
      const hsts = String(res.headers["strict-transport-security"] || "");
      if (!hsts) {
        issues.push("Missing 'Strict-Transport-Security' (HSTS) header over HTTPS.");
      }
    }

    const poweredBy = res.headers["x-powered-by"];
    if (poweredBy) {
      issues.push(`Server fingerprinting header exposed: 'X-Powered-By: ${poweredBy}'.`);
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
      errorDetails: `Header audit failed: ${message}`,
      remediation: meta.remediation,
      severity: meta.severity,
      category: meta.category,
      standardRef: meta.standardRef,
    };
  }
}

