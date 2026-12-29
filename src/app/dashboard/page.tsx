// src/app/dashboard/page.tsx
import { prisma } from "@/lib/prisma";
import { MonitorCard } from "@/components/MonitorCard";
import { AddMonitorModal } from "@/components/AddMonitorModal";
import { ShieldCheck, Activity, AlertOctagon, ScanSearch } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  // Ensure default dev organization exists
  const org = await prisma.organization.upsert({
    where: { slug: "dev-org" },
    update: {},
    create: {
      name: "Acme Security Corp",
      slug: "dev-org",
      plan: "PRO",
    },
    include: {
      monitors: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  const monitors = org.monitors || [];
  const healthyCount = monitors.filter((m) => m.status === "HEALTHY").length;
  const vulnerableCount = monitors.filter((m) => m.status === "VULNERABLE").length;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="border-b border-neutral-800 bg-neutral-900/50 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold text-sm">
              SK
            </div>
            <span className="font-semibold text-neutral-100 tracking-tight">SafeKen Cloud Monitor</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-neutral-400">
            <Link
              href="/dashboard/scanner"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              AI &amp; Code Scanner
            </Link>
            <span>
              Org: <strong className="text-neutral-200">{org.name}</strong>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-5">
            <div className="flex items-center justify-between text-neutral-400">
              <span className="text-xs uppercase tracking-wider">Monitored Endpoints</span>
              <Activity className="h-4 w-4 text-neutral-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-neutral-100">{monitors.length}</div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-5">
            <div className="flex items-center justify-between text-neutral-400">
              <span className="text-xs uppercase tracking-wider">Hardened Systems</span>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-emerald-400">{healthyCount}</div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-5">
            <div className="flex items-center justify-between text-neutral-400">
              <span className="text-xs uppercase tracking-wider">Vulnerable Vectors</span>
              <AlertOctagon className="h-4 w-4 text-rose-500" />
            </div>
            <div className="mt-2 text-3xl font-bold text-rose-400">{vulnerableCount}</div>
          </div>
        </div>

        <div className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-neutral-200">Active Webhook Monitors</h2>
            <AddMonitorModal orgId={org.id} />
          </div>

          <div className="flex flex-col gap-4">
            {monitors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-800 p-12 text-center text-neutral-500">
                <p>No webhook endpoints registered yet.</p>
                <p className="mt-1 text-xs">Click &quot;Add Webhook Endpoint&quot; above to add your first staging or production URL.</p>
              </div>
            ) : (
              monitors.map((m) => (
                <MonitorCard
                  key={m.id}
                  monitor={{
                    id: m.id,
                    name: m.name,
                    targetUrl: m.targetUrl,
                    provider: m.provider,
                    environment: m.environment,
                    status: m.status,
                    lastScore: m.lastScore,
                    lastRunAt: m.lastRunAt ? m.lastRunAt.toISOString() : null,
                  }}
                />
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
