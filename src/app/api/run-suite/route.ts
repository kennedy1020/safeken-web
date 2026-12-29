import { NextRequest, NextResponse } from 'next/server';
import { TestSuiteRunner } from '@/engine/runner';
import { getVectorMeta } from '@/engine/utils/remediationCatalog';
import { VectorContext } from '@/engine/types';
import { prisma } from '@/lib/prisma';
import { decryptSecret } from '@/lib/crypto';
import { validateTargetUrl } from '@/lib/urlGuard';
import { HealthStatus, ProviderType } from '@prisma/client';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { monitorId, targetUrl, secret, provider = 'GENERIC_HMAC' } = body;

    let context: VectorContext;
    const effectiveMonitorId: string | undefined = monitorId;

    if (monitorId) {
      const monitor = await prisma.monitor.findUnique({
        where: { id: monitorId },
      });

      if (!monitor) {
        return NextResponse.json(
          { success: false, error: `Webhook monitor with ID ${monitorId} not found.` },
          { status: 404 }
        );
      }

      // Decrypt stored secret using GCM auth tag
      const plainSecret = decryptSecret({
        ciphertext: monitor.encryptedSecret,
        iv: monitor.iv,
        authTag: monitor.authTag,
      });

      context = {
        targetUrl: monitor.targetUrl,
        provider: monitor.provider,
        signingSecret: plainSecret,
      };
    } else {
      if (!targetUrl || !secret) {
        return NextResponse.json(
          { success: false, error: 'Provide either monitorId or both targetUrl and secret.' },
          { status: 400 }
        );
      }

      context = {
        targetUrl,
        provider: (provider as ProviderType) || ProviderType.GENERIC_HMAC,
        signingSecret: secret,
      };
    }

    // SSRF defense before dispatching outbound probes
    const urlCheck = validateTargetUrl(context.targetUrl);
    if (!urlCheck.allowed) {
      return NextResponse.json(
        { success: false, error: urlCheck.reason || 'Blocked targetUrl.' },
        { status: 400 }
      );
    }

    // Execute the suite
    const runner = new TestSuiteRunner(context);
    const suiteResult = await runner.executeSuite();

    // Save test run record if monitorId is available
    if (effectiveMonitorId) {
      try {
        const failedVectors = suiteResult.results.filter((r) => !r.passed);
        const hasSevereFailure = failedVectors.some((v) => {
          const sev = getVectorMeta(v.vectorCode).severity;
          return sev === 'CRITICAL' || sev === 'HIGH';
        });
        const status: HealthStatus =
          failedVectors.length === 0
            ? HealthStatus.HEALTHY
            : hasSevereFailure
            ? HealthStatus.VULNERABLE
            : HealthStatus.DEGRADED;

        await prisma.testRun.create({
          data: {
            monitorId: effectiveMonitorId,
            overallPassed: suiteResult.overallPassed,
            compositeScore: suiteResult.compositeScore,
            totalLatencyMs: suiteResult.totalLatencyMs,
            triggeredBy: 'MANUAL_CLI',
            vectorResults: {
              create: suiteResult.results.map((r) => ({
                vectorCode: r.vectorCode,
                name: r.name,
                passed: r.passed,
                httpStatus: r.httpStatus,
                latencyMs: r.latencyMs,
                errorDetails: r.errorDetails,
                remediation: r.remediation,
              })),
            },
          },
        });

        // Update monitor status and last score
        await prisma.monitor.update({
          where: { id: effectiveMonitorId },
          data: {
            status,
            lastScore: suiteResult.compositeScore,
            lastRunAt: new Date(),
          },
        });
      } catch (dbError) {
        console.error('Failed to log test run to database:', dbError);
      }
    }

    return NextResponse.json({ success: true, suiteResult });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: 'Failed to execute verification test suite', details: message },
      { status: 500 }
    );
  }
}
