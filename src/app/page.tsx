import Link from 'next/link';
import {
  ShieldCheck,
  Lock,
  Zap,
  ArrowRight,
  CheckCircle,
  Activity,
  Sparkles,
} from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Background glow effects */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-emerald-500/10 via-transparent to-transparent blur-3xl pointer-events-none" />

      {/* Navigation */}
      <header className="relative border-b border-slate-800/60 bg-slate-950/70 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="font-bold tracking-tight text-white text-lg">WebhookGuard</span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Live Demo
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm hover:bg-emerald-400 active:scale-95 transition-all shadow-md shadow-emerald-500/20"
            >
              Sign In to Console
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-medium mb-6">
          <Sparkles className="h-3.5 w-3.5" />
          Cryptographic Webhook Security Engine
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight">
          Bulletproof Webhook Security &amp; <span className="text-emerald-400">Synthetic Cryptographic Audits</span>
        </h1>

        <p className="mt-6 text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Continuously test your webhook consumers against HMAC forgery, replay windows, payload tampering, and timing side-channels before malicious actors exploit them.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-base hover:bg-emerald-400 active:scale-95 transition-all shadow-xl shadow-emerald-500/25"
          >
            Launch Security Monitor
            <ArrowRight className="h-5 w-5" />
          </Link>
          <a
            href="#architecture"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-300 font-semibold text-base hover:bg-slate-800 hover:text-white transition-all"
          >
            Explore Attack Vectors
          </a>
        </div>

        {/* Trust Badges */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <CheckCircle className="h-4 w-4 text-emerald-400" /> AES-256 Secret Storage
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle className="h-4 w-4 text-emerald-400" /> Constant-Time Timing Checks
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle className="h-4 w-4 text-emerald-400" /> Automated Compliance Deliverables
          </span>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="architecture" className="py-16 border-t border-slate-800/60 bg-slate-900/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-2xl font-bold text-white tracking-tight">Enterprise Webhook Hardening</h2>
            <p className="text-sm text-slate-400 mt-2">Comprehensive protection separated into clean architectural layers.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 backdrop-blur-md">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">HMAC &amp; Integrity Vectors</h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Synthetic dispatches test signature header enforcement, truncated digests, forged secrets, and body tampering.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 backdrop-blur-md">
              <div className="h-10 w-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-4">
                <Zap className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">Replay &amp; Idempotency Probes</h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Evaluates timestamp drift windows, expired payload rejection, and duplicate event deduplication handling.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 backdrop-blur-md">
              <div className="h-10 w-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 mb-4">
                <Activity className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-semibold text-white">Timing Side-Channel Analysis</h3>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Measures response latency variance to verify constant-time comparison and eliminate string comparison leaks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-8 text-center text-xs text-slate-500">
        <p>WebhookGuard &copy; 2026. Cryptographic security testing and compliance engine.</p>
      </footer>
    </div>
  );
}
