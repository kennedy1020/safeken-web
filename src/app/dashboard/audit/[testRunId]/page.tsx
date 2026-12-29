// src/app/dashboard/audit/[testRunId]/page.tsx
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle, ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { PrintButton } from "@/components/PrintButton";
import { getVectorMeta, SEVERITY_ORDER } from "@/engine/utils/remediationCatalog";
import { VectorSeverity } from "@/engine/types";

export const dynamic = "force-dynamic";

const SEVERITY_BADGE_STYLES: Record<VectorSeverity, string> = {
  CRITICAL: "border-rose-500/40 bg-rose-500/15 text-rose-300 print:border-rose-600 print:text-rose-700",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300 print:border-orange-600 print:text-orange-700",
  MEDIUM: "border-amber-500/40 bg-amber-500/15 text-amber-300 print:border-amber-600 print:text-amber-700",
  LOW: "border-sky-500/40 bg-sky-500/15 text-sky-300 print:border-sky-600 print:text-sky-700",
};

export default async function AuditReportPage({
  params,
}: {
  params: Promise<{ testRunId: string }>;
}) {
  const { testRunId } = await params;

  const run = await prisma.testRun.findUnique({
    where: { id: testRunId },
    include: {
      vectorResults: true,
      monitor: {
        include: { organization: true },
      },
    },
  });

  if (!run) {
    notFound();
  }

  const { monitor } = run;
  const enrichedResults = run.vectorResults
    .map((v) => ({
      ...v,
      meta: getVectorMeta(v.vectorCode),
    }))
    .sort((a, b) => {
      if (a.passed !== b.passed) return a.passed ? 1 : -1;
      return SEVERITY_ORDER[a.meta.severity] - SEVERITY_ORDER[b.meta.severity];
    });

  const failedResults = enrichedResults.filter((v) => !v.passed);
  const passedVectors = enrichedResults.length - failedResults.length;
  const totalVectors = enrichedResults.length;

  const severityCounts: Record<VectorSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };
  for (const f of failedResults) {
    severityCounts[f.meta.severity] += 1;
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 print:bg-white print:text-black">
      {/* Non-printing Control Bar */}
      <div className="border-b border-neutral-800 bg-neutral-900/80 px-6 py-3 print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-neutral-200 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
          <PrintButton />
        </div>
      </div>

      {/* Audit Document Container */}
      <div className="mx-auto max-w-4xl px-8 py-12 print:px-0 print:py-0">
        {/* Document Header */}
        <div className="border-b border-neutral-800 pb-8 print:border-neutral-300">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-emerald-500 print:text-emerald-700">
                SafeKen Security Intelligence
              </span>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-100 print:text-black">
                Webhook, API &amp; AI-App Security Audit
              </h1>
              <p className="mt-1 text-xs text-neutral-400 print:text-neutral-600">
                Audit Reference: <span className="font-mono">{run.id}</span>
              </p>
            </div>

            <div className="text-right">
              <div className="inline-block rounded-xl border border-neutral-800 bg-neutral-900/60 px-4 py-2 print:border-neutral-300 print:bg-neutral-50">
                <div className="text-3xl font-extrabold text-neutral-100 print:text-black">
                  {run.compositeScore}
                  <span className="text-sm font-normal text-neutral-500">/100</span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-neutral-400">Security Score</div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 rounded-lg bg-neutral-900/40 p-4 text-xs sm:grid-cols-4 print:bg-neutral-100 print:text-black">
            <div>
              <span className="text-neutral-500">Client / Target:</span>
              <p className="font-medium text-neutral-200 print:text-black">{monitor.organization.name}</p>
            </div>
            <div>
              <span className="text-neutral-500">Gateway Provider:</span>
              <p className="font-medium text-neutral-200 print:text-black">{monitor.provider}</p>
            </div>
            <div>
              <span className="text-neutral-500">Environment:</span>
              <p className="font-medium text-neutral-200 print:text-black">{monitor.environment}</p>
            </div>
            <div>
              <span className="text-neutral-500">Audit Timestamp:</span>
              <p className="font-medium text-neutral-200 print:text-black">{new Date(run.createdAt).toUTCString()}</p>
            </div>
          </div>

          {failedResults.length > 0 && (
            <div className="mt-4 grid grid-cols-4 gap-3 text-center text-xs">
              {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as VectorSeverity[]).map((sev) => (
                <div
                  key={sev}
                  className={`rounded-lg border px-3 py-2 ${SEVERITY_BADGE_STYLES[sev]}`}
                >
                  <div className="text-lg font-bold">{severityCounts[sev]}</div>
                  <div className="text-[10px] uppercase tracking-wider">{sev}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Executive Summary */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300 print:text-black">
            1. Executive Assessment
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-400 print:text-neutral-700">
            {run.overallPassed
              ? `All ${totalVectors} defensive security checks passed. The endpoint enforces cryptographic signature checks, replay protection, strict error handling, safe HTTP/CORS headers, and AI/schema hygiene.`
              : `The evaluated endpoint failed ${failedResults.length} of ${totalVectors} defensive security checks (${passedVectors} passed). Findings include ${severityCounts.CRITICAL} Critical, ${severityCounts.HIGH} High, ${severityCounts.MEDIUM} Medium, and ${severityCounts.LOW} Low severity issues. Review the prioritized action plan below to close the easiest entry points first.`}
          </p>
        </section>

        {/* Prioritized Action Plan */}
        {failedResults.length > 0 && (
          <section className="mt-8 rounded-xl border border-rose-500/20 bg-rose-500/5 p-5 print:border-neutral-400 print:bg-neutral-50">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-rose-300 print:text-black">
              <ShieldAlert className="h-4 w-4" />
              2. Suggested Priority Action Plan
            </h2>
            <ol className="mt-3 space-y-2 text-xs text-neutral-300 print:text-black">
              {failedResults.map((v, idx) => (
                <li key={v.id} className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-semibold text-neutral-100 print:text-black">
                      {idx + 1}. {v.name}
                    </span>
                    <span className="ml-2 font-mono text-[10px] text-neutral-400">
                      {v.meta.standardRef}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_BADGE_STYLES[v.meta.severity]}`}
                  >
                    {v.meta.severity}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Vector Evaluation Matrix */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300 print:text-black">
            {failedResults.length > 0 ? "3" : "2"}. Diagnostic Vector Matrix
          </h2>

          <div className="mt-3 overflow-hidden rounded-lg border border-neutral-800 print:border-neutral-300">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-900 text-neutral-400 print:bg-neutral-100 print:text-black">
                <tr>
                  <th className="px-4 py-3">Security / Resilience Check</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">HTTP Status</th>
                  <th className="px-4 py-3">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300 print:divide-neutral-200 print:text-black">
                {enrichedResults.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{v.name}</div>
                      <div className="font-mono text-[10px] text-neutral-500">
                        {v.meta.category} &bull; {v.meta.standardRef}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_BADGE_STYLES[v.meta.severity]}`}
                      >
                        {v.meta.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {v.passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 print:text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Passed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-400 print:text-rose-700">
                          <XCircle className="h-3.5 w-3.5" /> Failed
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">{v.httpStatus ?? "N/A"}</td>
                    <td className="px-4 py-3 font-mono">{v.latencyMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Technical Findings & Remediations */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300 print:text-black">
            {failedResults.length > 0 ? "4" : "3"}. Detailed Technical Findings &amp; Code Remediations
          </h2>

          <div className="mt-4 flex flex-col gap-6">
            {enrichedResults.map((v) => (
              <div
                key={v.id}
                className="rounded-lg border border-neutral-800/80 bg-neutral-900/40 p-4 print:border-neutral-300 print:bg-neutral-50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-medium text-neutral-200 print:text-black">{v.name}</h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_BADGE_STYLES[v.meta.severity]}`}
                    >
                      {v.meta.severity}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-neutral-500">
                    [{v.vectorCode}] &bull; {v.meta.standardRef}
                  </span>
                </div>

                {v.errorDetails ? (
                  <div className="mt-2 text-xs leading-relaxed text-rose-400 print:text-rose-700">
                    <strong>Vulnerability Identified:</strong> {v.errorDetails}
                  </div>
                ) : (
                  <div className="mt-1 text-xs text-neutral-400 print:text-neutral-600">
                    Defensive assertion satisfied. No exploit-enabling weakness was detected for this check.
                  </div>
                )}

                {v.remediation && (
                  <div className="mt-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 print:text-black">
                      {v.passed ? "Hardening Advisory:" : "Recommended Engineering Remediation:"}
                    </span>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap rounded bg-neutral-950 p-3 font-mono text-[11px] text-neutral-300 print:border print:border-neutral-300 print:bg-white print:text-black">
                      {v.remediation}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Audit Sign-Off */}
        <footer className="mt-12 border-t border-neutral-800 pt-6 text-center text-xs text-neutral-500 print:border-neutral-300 print:text-neutral-600">
          Generated automatically by SafeKen Cloud Monitor &bull; Defensive Security Audit Engine
        </footer>
      </div>
    </div>
  );
}
