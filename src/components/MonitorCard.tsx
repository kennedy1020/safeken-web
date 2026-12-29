// src/components/MonitorCard.tsx
"use client";

import { useState } from "react";
import { ShieldCheck, ShieldAlert, AlertTriangle, Play, RefreshCw, FileText } from "lucide-react";
import Link from "next/link";

export interface VectorResult {
  vectorCode: string;
  name: string;
  passed: boolean;
  httpStatus: number | null;
  latencyMs: number;
}

interface MonitorProps {
  monitor: {
    id: string;
    name: string;
    targetUrl: string;
    provider: string;
    environment: string;
    status: "HEALTHY" | "VULNERABLE" | "DEGRADED" | "DOWN";
    lastScore: number;
    lastRunAt: string | null;
  };
}

export function MonitorCard({ monitor: initialMonitor }: MonitorProps) {
  const [monitor, setMonitor] = useState(initialMonitor);
  const [running, setRunning] = useState(false);
  const [latestRunId, setLatestRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleTriggerRun() {
    setRunning(true);
    setError(null);

    try {
      const res = await fetch(`/api/run-suite/${monitor.id}`, { method: "POST" });
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Failed to execute test suite");
      }

      setMonitor((prev) => ({
        ...prev,
        status: json.data.status,
        lastScore: json.data.compositeScore,
        lastRunAt: new Date().toISOString(),
      }));
      setLatestRunId(json.data.testRunId);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    } finally {
      setRunning(false);
    }
  }

  const statusConfig = {
    HEALTHY: { bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", icon: ShieldCheck, label: "Hardened" },
    VULNERABLE: { bg: "bg-rose-500/10 text-rose-400 border-rose-500/20", icon: ShieldAlert, label: "Vulnerable" },
    DEGRADED: { bg: "bg-amber-500/10 text-amber-400 border-amber-500/20", icon: AlertTriangle, label: "Degraded SLA" },
    DOWN: { bg: "bg-neutral-800 text-neutral-400 border-neutral-700", icon: ShieldAlert, label: "Offline" },
  }[monitor.status];

  const StatusIcon = statusConfig.icon;

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-6 backdrop-blur-md shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="font-semibold text-lg text-neutral-100">{monitor.name}</h3>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusConfig.bg}`}>
              <StatusIcon className="h-3.5 w-3.5" />
              {statusConfig.label}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-neutral-400 break-all">{monitor.targetUrl}</p>
        </div>

        <div className="text-right">
          <div className="text-2xl font-bold tracking-tight text-neutral-100">
            {monitor.lastScore}
            <span className="text-xs font-normal text-neutral-500">/100</span>
          </div>
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Risk Score</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-800/80 pt-4">
        <div className="flex items-center gap-4 text-xs text-neutral-400">
          <span>Provider: <strong className="text-neutral-200">{monitor.provider}</strong></span>
          <span>Env: <strong className="text-neutral-200">{monitor.environment}</strong></span>
          <span>Last Tested: {monitor.lastRunAt ? new Date(monitor.lastRunAt).toLocaleTimeString() : "Never"}</span>
        </div>

        <div className="flex items-center gap-2">
          {latestRunId && (
            <Link
              href={`/dashboard/audit/${latestRunId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-700 transition"
            >
              <FileText className="h-3.5 w-3.5" />
              View Audit Report
            </Link>
          )}

          <button
            onClick={handleTriggerRun}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
          >
            {running ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Testing Vectors...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Run Suite
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-xs text-rose-400">
          Execution Error: {error}
        </div>
      )}
    </div>
  );
}
