// src/app/dashboard/scanner/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  ScanSearch,
  FolderSearch,
  AlertTriangle,
  Loader2,
  GitBranch,
  CheckCircle2,
} from "lucide-react";
import type { StaticAuditReport } from "@/engine/auditor/types";
import type { VectorSeverity } from "@/engine/types";

const SEVERITY_STYLES: Record<VectorSeverity, string> = {
  CRITICAL: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  HIGH: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  MEDIUM: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  LOW: "border-sky-500/40 bg-sky-500/15 text-sky-300",
};

export default function SecurityScannerPage() {
  const [filePath, setFilePath] = useState("src/app/api/agent/route.ts");
  const [codeSnippet, setCodeSnippet] = useState("");
  const [packageJson, setPackageJson] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<StaticAuditReport | null>(null);

  async function runAudit(mode: "workspace" | "payload") {
    setLoading(true);
    setError(null);
    try {
      const payload =
        mode === "workspace"
          ? { mode: "workspace" }
          : {
              mode: "payload",
              files: codeSnippet.trim()
                ? [{ path: filePath.trim() || "snippet.ts", content: codeSnippet }]
                : [],
              packageJson: packageJson.trim() || undefined,
            };

      const res = await fetch("/api/static-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Audit failed.");
      }
      setReport(json.report);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-neutral-200 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </Link>
            <span className="text-neutral-700">/</span>
            <span className="text-sm font-semibold text-neutral-100">
              AI &amp; App Vulnerability Scanner
            </span>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-emerald-300">
            Defensive Static Audit
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Static Vulnerability, AI-App &amp; Supply-Chain Auditor
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-neutral-400">
            Read-only defensive code &amp; dependency audit covering all 13 high-impact web, API,
            and AI-app weakness categories—plus multi-step risk chaining and prioritized fixes.
            Never executes submitted code or sends exploit traffic.
          </p>
        </div>

        {/* Input Panel */}
        <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
            <h2 className="text-sm font-semibold text-neutral-200">
              Run Security Posture Audit
            </h2>
            <button
              onClick={() => runAudit("workspace")}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition cursor-pointer"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderSearch className="h-3.5 w-3.5" />}
              Scan Current Workspace (Read-Only)
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-neutral-300">
                File Path (helps apply route/component rules)
              </label>
              <input
                type="text"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                placeholder="src/app/api/checkout/route.ts"
                className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none"
              />
              <label className="mt-3 block text-xs font-medium text-neutral-300">
                Paste Source Code to Audit
              </label>
              <textarea
                rows={9}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder="Paste TypeScript/JavaScript/SQL code to inspect for IDOR, injection, XSS, SSRF, prompt injection, excessive agency, business logic, or AI blind spots..."
                className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300">
                Optional: Paste package.json (Supply-Chain Check)
              </label>
              <textarea
                rows={12}
                value={packageJson}
                onChange={(e) => setPackageJson(e.target.value)}
                placeholder='{"dependencies": {"next": "16.4.3", ...}}'
                className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 font-mono text-xs text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-neutral-500">
              Secrets matched during analysis are automatically redacted. `.env*` files are skipped during workspace scans.
            </p>
            <button
              onClick={() => runAudit("payload")}
              disabled={loading || (!codeSnippet.trim() && !packageJson.trim())}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanSearch className="h-3.5 w-3.5" />}
              Audit Pasted Code
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}
        </section>

        {/* Results */}
        {report && (
          <div className="mt-8 space-y-8">
            {/* Score & Severity Summary */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-6">
              <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-neutral-400">
                    Security Score
                  </span>
                  {report.overallRisk === "CLEAN" ? (
                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-rose-400" />
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold text-white">
                    {report.securityScore}
                  </span>
                  <span className="text-sm text-neutral-500">/100</span>
                </div>
                <p className="mt-1 text-xs text-neutral-400">
                  Risk: <strong className="text-neutral-200">{report.overallRisk}</strong> &bull;{" "}
                  {report.filesScanned} file(s) scanned
                </p>
              </div>

              {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as VectorSeverity[]).map((sev) => (
                <div
                  key={sev}
                  className={`rounded-xl border p-5 ${SEVERITY_STYLES[sev]}`}
                >
                  <div className="text-[11px] uppercase tracking-wider opacity-80">{sev}</div>
                  <div className="mt-2 text-3xl font-bold">
                    {report.severityBreakdown[sev]}
                  </div>
                </div>
              ))}
            </section>

            {/* Multi-Step Risk Chains */}
            {report.attackChains.length > 0 && (
              <section className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-6">
                <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-rose-300">
                  <GitBranch className="h-4 w-4" />
                  Multi-Step Risk Chains Detected ({report.attackChains.length})
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {report.attackChains.map((chain) => (
                    <div
                      key={chain.id}
                      className="rounded-lg border border-rose-500/20 bg-neutral-950/80 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white">{chain.title}</h3>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_STYLES[chain.severity]}`}
                        >
                          {chain.severity}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-neutral-400">
                        {chain.explanation}
                      </p>
                      <ol className="mt-3 list-decimal space-y-1 pl-4 text-xs text-neutral-300">
                        {chain.remediationOrder.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 13-Category Coverage Matrix */}
            <section>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-neutral-300">
                13-Category Vulnerability Coverage
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {report.categorySummary.map((cat) => (
                  <div
                    key={cat.category}
                    className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-neutral-200">{cat.label}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-neutral-500">
                          {cat.owaspRef}
                        </div>
                      </div>
                      {cat.findingCount === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Clear
                        </span>
                      ) : (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            SEVERITY_STYLES[cat.highestSeverity || "MEDIUM"]
                          }`}
                        >
                          {cat.findingCount} found
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Detailed Findings & Solutions */}
            <section>
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-neutral-300">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Prioritized Findings &amp; Suggested Fixes ({report.findings.length})
              </h2>

              {report.findings.length === 0 ? (
                <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-8 text-center text-sm text-emerald-300">
                  No static risk patterns detected across all 13 categories. Continue combining
                  static audits with live endpoint verification on the Dashboard.
                </div>
              ) : (
                <div className="mt-3 space-y-4">
                  {report.findings.map((f, idx) => (
                    <div
                      key={`${f.ruleId}-${f.filePath}-${f.line}-${idx}`}
                      className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SEVERITY_STYLES[f.severity]}`}
                          >
                            {f.severity}
                          </span>
                          <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                        </div>
                        <span className="font-mono text-[11px] text-neutral-500">
                          {f.standardRef}
                        </span>
                      </div>

                      <div className="mt-2 font-mono text-[11px] text-neutral-400">
                        {f.filePath}:{f.line} &bull; {f.categoryLabel}
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-neutral-300">
                        {f.description}
                      </p>

                      <div className="mt-2 rounded border border-neutral-800 bg-neutral-950 px-3 py-2 font-mono text-[11px] text-rose-300 overflow-x-auto">
                        {f.evidence}
                      </div>

                      <div className="mt-3">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                          Suggested Solution:
                        </span>
                        <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded border border-emerald-500/20 bg-neutral-950 p-3 font-mono text-[11px] text-neutral-200">
                          {f.remediation}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

