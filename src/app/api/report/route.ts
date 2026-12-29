import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getVectorMeta, SEVERITY_ORDER } from '@/engine/utils/remediationCatalog';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const testRunId = searchParams.get('testRunId');
    const monitorId = searchParams.get('monitorId');

    let run;
    if (testRunId) {
      run = await prisma.testRun.findUnique({
        where: { id: testRunId },
        include: { vectorResults: true, monitor: true },
      });
    } else if (monitorId) {
      run = await prisma.testRun.findFirst({
        where: { monitorId },
        orderBy: { createdAt: 'desc' },
        include: { vectorResults: true, monitor: true },
      });
    } else {
      run = await prisma.testRun.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { vectorResults: true, monitor: true },
      });
    }

    if (!run) {
      return NextResponse.json(
        {
          success: false,
          error: 'No test run found to generate report for. Run a verification test suite first.',
        },
        { status: 404 }
      );
    }

    const failedResults = run.vectorResults.filter((r) => !r.passed);
    const hasFailedCode = (codes: string[]) =>
      failedResults.some((r) => codes.includes(r.vectorCode));

    const severityBreakdown = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const r of failedResults) {
      severityBreakdown[getVectorMeta(r.vectorCode).severity] += 1;
    }

    // Format compliance deliverable
    const complianceAssessment = {
      executiveSummary: {
        monitorName: run.monitor.name,
        targetUrl: run.monitor.targetUrl,
        provider: run.monitor.provider,
        environment: run.monitor.environment,
        compositeScore: run.compositeScore,
        overallStatus: run.overallPassed ? 'COMPLIANT' : 'NON-COMPLIANT',
        assessmentDate: run.createdAt,
        totalVectorsTested: run.vectorResults.length,
        passed: run.vectorResults.length - failedResults.length,
        failed: failedResults.length,
        severityBreakdown,
      },
      standardsEvaluation: {
        owaspApiSecurity:
          severityBreakdown.CRITICAL > 0 || severityBreakdown.HIGH > 0
            ? 'At Risk (Authentication, Misconfiguration, or Leakage Findings)'
            : run.overallPassed
            ? 'Passed'
            : 'Needs Hardening (Medium/Low Findings)',
        signatureIntegrity: hasFailedCode([
          'SIG_VERIFY_REJECTION',
          'MISSING_SIGNATURE',
          'BODY_TAMPER_CHECK',
        ])
          ? 'Failed (Missing, forged, or modified signatures accepted)'
          : 'Verified',
        replayProtection: hasFailedCode([
          'TIMESTAMP_REPLAY_WINDOW',
          'CONCURRENT_IDEMPOTENCY',
        ])
          ? 'Failed (Stale timestamps or concurrent duplicates mishandled)'
          : 'Verified',
        errorAndSecretLeakage: hasFailedCode(['ERROR_INFO_LEAKAGE'])
          ? 'Failed (Stack trace, DB error, or secret pattern exposed)'
          : 'Verified',
        transportAndHeaders: hasFailedCode([
          'SECURITY_HEADERS_TLS',
          'CORS_POLICY_CHECK',
          'HTTP_METHOD_HYGIENE',
        ])
          ? 'Failed (Weak TLS/security headers, CORS, or HTTP method hygiene)'
          : 'Verified',
        aiAppHygiene: hasFailedCode(['AI_ENDPOINT_HYGIENE'])
          ? 'Failed (Unexpected field acceptance, echo, or AI config exposure)'
          : 'Verified',
        rateLimitingAndSla: hasFailedCode([
          'LATENCY_THRESHOLD',
          'RATE_LIMIT_HEADERS',
        ])
          ? 'Needs Attention (SLA latency exceeded or no rate-limit headers observed)'
          : 'Verified',
      },
      vectorAuditTrail: run.vectorResults.map((r) => {
        const meta = getVectorMeta(r.vectorCode);
        return {
          vector: r.name,
          code: r.vectorCode,
          severity: meta.severity,
          category: meta.category,
          standardRef: meta.standardRef,
          passed: r.passed,
          httpStatus: r.httpStatus,
          latencyMs: r.latencyMs,
          details: r.errorDetails,
          remediation: r.remediation,
        };
      }),
      remediationSteps: failedResults
        .map((r) => {
          const meta = getVectorMeta(r.vectorCode);
          return {
            severity: meta.severity,
            category: meta.category,
            standardRef: meta.standardRef,
            vectorCode: r.vectorCode,
            issue: r.errorDetails || `${r.name} failed`,
            recommendation: r.remediation || meta.remediation,
          };
        })
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
    };

    return NextResponse.json({ success: true, report: complianceAssessment });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: 'Failed to format audit deliverables', details: message },
      { status: 500 }
    );
  }
}
