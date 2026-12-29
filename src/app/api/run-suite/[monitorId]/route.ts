// src/app/api/run-suite/[monitorId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { validateTargetUrl } from "@/lib/urlGuard";
import { TestSuiteRunner } from "@/engine/runner";
import { getVectorMeta } from "@/engine/utils/remediationCatalog";
import { HealthStatus } from "@prisma/client";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ monitorId: string }> }
) {
  try {
    const { monitorId } = await params;

    // 1. Fetch monitor configuration and encrypted vault payload
    const monitor = await prisma.monitor.findUnique({
      where: { id: monitorId },
    });

    if (!monitor) {
      return NextResponse.json(
        { error: `Monitor with ID '${monitorId}' not found` },
        { status: 404 }
      );
    }

    // 2. Decrypt signing secret in memory
    let plainSecret: string;
    try {
      plainSecret = decryptSecret({
        ciphertext: monitor.encryptedSecret,
        iv: monitor.iv,
        authTag: monitor.authTag,
      });
    } catch (cryptoErr) {
      console.error("[VAULT_DECRYPT_FAIL]:", cryptoErr);
      return NextResponse.json(
        { error: "Cryptographic vault verification failed. Secret corrupted." },
        { status: 500 }
      );
    }

    // 2.5 SSRF defense check before probing
    const urlCheck = validateTargetUrl(monitor.targetUrl);
    if (!urlCheck.allowed) {
      return NextResponse.json(
        { error: urlCheck.reason || "Target URL is blocked by security policy." },
        { status: 400 }
      );
    }

    // 3. Initialize and execute the synthetic vector suite
    const runner = new TestSuiteRunner({
      targetUrl: monitor.targetUrl,
      provider: monitor.provider,
      signingSecret: plainSecret,
      timeoutMs: 6000,
    });

    const executionResult = await runner.executeSuite();

    // 4. Derive health status from vector severity outcomes
    let calculatedStatus: HealthStatus = "HEALTHY";
    const failedVectors = executionResult.results.filter((r) => !r.passed);

    if (failedVectors.length > 0) {
      const hasSecurityFailures = failedVectors.some((v) => {
        const severity = getVectorMeta(v.vectorCode).severity;
        return severity === "CRITICAL" || severity === "HIGH";
      });
      calculatedStatus = hasSecurityFailures ? "VULNERABLE" : "DEGRADED";
    }

    // 5. Persist TestRun and VectorResult records atomically
    const testRun = await prisma.$transaction(async (tx) => {
      // Create primary test run log
      const run = await tx.testRun.create({
        data: {
          monitorId: monitor.id,
          overallPassed: executionResult.overallPassed,
          compositeScore: executionResult.compositeScore,
          totalLatencyMs: executionResult.totalLatencyMs,
          triggeredBy: "MANUAL_CLI",
          vectorResults: {
            create: executionResult.results.map((v) => ({
              vectorCode: v.vectorCode,
              name: v.name,
              passed: v.passed,
              httpStatus: v.httpStatus,
              latencyMs: v.latencyMs,
              errorDetails: v.errorDetails,
              remediation: v.remediation,
            })),
          },
        },
        include: {
          vectorResults: true,
        },
      });

      // Update parent monitor status & risk score
      await tx.monitor.update({
        where: { id: monitor.id },
        data: {
          status: calculatedStatus,
          lastScore: executionResult.compositeScore,
          lastRunAt: new Date(),
        },
      });

      return run;
    });

    return NextResponse.json(
      {
        data: {
          testRunId: testRun.id,
          status: calculatedStatus,
          compositeScore: executionResult.compositeScore,
          totalLatencyMs: executionResult.totalLatencyMs,
          overallPassed: executionResult.overallPassed,
          severityBreakdown: executionResult.severityBreakdown,
          remediationPlan: executionResult.remediationPlan,
          vectorResults: testRun.vectorResults,
        },
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[SUITE_EXECUTION_FATAL]:", error);
    return NextResponse.json(
      { error: `Suite execution failed: ${message}` },
      { status: 500 }
    );
  }
}
