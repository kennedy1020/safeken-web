// src/engine/runner.ts
import {
  VectorContext,
  SuiteExecutionResult,
  SyntheticEvent,
  VectorOutput,
  RemediationItem,
  SeverityBreakdown,
} from "./types";
import { runSignatureVerificationVector } from "./vectors/signatureVerification";
import { runMissingSignatureVector } from "./vectors/missingSignature";
import { runPayloadTamperingVector } from "./vectors/payloadTampering";
import { runTimestampReplayVector } from "./vectors/timestampReplay";
import { runConcurrencyReplayVector } from "./vectors/concurrencyReplay";
import { runErrorLeakageVector } from "./vectors/errorLeakage";
import { runSecurityHeadersVector } from "./vectors/securityHeaders";
import { runCorsPolicyVector } from "./vectors/corsPolicy";
import { runHttpMethodHygieneVector } from "./vectors/httpMethodHygiene";
import { runAiEndpointHygieneVector } from "./vectors/aiEndpointHygiene";
import { evaluateRateLimitPresence } from "./vectors/rateLimitPresence";
import { runLatencyThresholdWithHeaders } from "./vectors/latencyThreshold";
import { getVectorMeta, SEVERITY_ORDER } from "./utils/remediationCatalog";

export class TestSuiteRunner {
  constructor(private context: VectorContext) {}

  /**
   * Generates a unique, non-destructive synthetic event payload.
   */
  private generateSyntheticEvent(): SyntheticEvent {
    const id = `safeken_test_${Date.now()}`;
    const payload = {
      event: "charge.success",
      id,
      data: {
        id,
        reference: `ref_${Date.now()}`,
        amount: 5000,
        currency: "USD",
        status: "success",
        customer: { email: "audit-agent@safeken.io" },
        metadata: {
          isSyntheticTest: true,
          platform: "SafeKen Cloud Monitor",
        },
      },
    };

    return {
      eventId: id,
      reference: payload.data.reference,
      payload,
      rawBody: JSON.stringify(payload),
    };
  }

  /**
   * Executes all defensive security & resilience vectors, computes a weighted
   * security score, and builds a prioritized remediation action plan.
   */
  async executeSuite(): Promise<SuiteExecutionResult> {
    const event = this.generateSyntheticEvent();
    const results: VectorOutput[] = [];

    // 1. Cryptographic & Authentication Controls
    results.push(await runSignatureVerificationVector(this.context, event));
    results.push(await runMissingSignatureVector(this.context, event));
    results.push(await runPayloadTamperingVector(this.context, event));

    // 2. Replay & Race Condition Protection
    results.push(await runTimestampReplayVector(this.context, event));
    results.push(await runConcurrencyReplayVector(this.context, event));

    // 3. Web/API Hardening & Leak Detection
    results.push(await runErrorLeakageVector(this.context));
    results.push(await runSecurityHeadersVector(this.context));
    results.push(await runCorsPolicyVector(this.context));
    results.push(await runHttpMethodHygieneVector(this.context));

    // 4. AI-App & Unexpected Schema Safety Hygiene
    results.push(await runAiEndpointHygieneVector(this.context, event));

    // 5. Latency SLA & Passive Rate-Limit Signal Check
    const latencyResult = await runLatencyThresholdWithHeaders(this.context, event);
    results.push(latencyResult.output);
    results.push(
      evaluateRateLimitPresence({
        httpStatus: latencyResult.output.httpStatus,
        headers: latencyResult.responseHeaders,
      })
    );

    const totalLatencyMs = results.reduce((sum, r) => sum + r.latencyMs, 0);
    const passedCount = results.filter((r) => r.passed).length;
    const overallPassed = passedCount === results.length;

    // Weighted composite score normalized to 0..100
    const totalWeight = results.reduce(
      (sum, r) => sum + getVectorMeta(r.vectorCode).weight,
      0
    );
    const earnedWeight = results.reduce(
      (sum, r) => sum + (r.passed ? getVectorMeta(r.vectorCode).weight : 0),
      0
    );
    const compositeScore =
      totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

    // Severity breakdown & prioritized remediation plan for failed vectors
    const severityBreakdown: SeverityBreakdown = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
    };

    const remediationPlan: RemediationItem[] = results
      .filter((r) => !r.passed)
      .map((r) => {
        const meta = getVectorMeta(r.vectorCode);
        severityBreakdown[meta.severity] += 1;
        return {
          vectorCode: r.vectorCode,
          name: r.name,
          severity: meta.severity,
          category: meta.category,
          standardRef: meta.standardRef,
          issue: r.errorDetails || `${r.name} failed security assertion.`,
          remediation: r.remediation || meta.remediation,
        };
      })
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

    return {
      overallPassed,
      compositeScore,
      totalLatencyMs,
      results,
      severityBreakdown,
      remediationPlan,
    };
  }
}
