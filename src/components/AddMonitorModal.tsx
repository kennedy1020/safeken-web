// src/components/AddMonitorModal.tsx
"use client";

import { useState } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

interface AddMonitorModalProps {
  orgId: string;
}

export function AddMonitorModal({ orgId }: AddMonitorModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    targetUrl: "",
    provider: "PAYSTACK",
    signingSecret: "",
    environment: "STAGING",
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, orgId }),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Failed to create monitor");
      }

      setIsOpen(false);
      setFormData({
        name: "",
        targetUrl: "",
        provider: "PAYSTACK",
        signingSecret: "",
        environment: "STAGING",
      });
      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition cursor-pointer"
      >
        <Plus className="h-4 w-4" />
        Add Webhook Endpoint
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-xl border border-neutral-800 bg-neutral-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
              <h2 className="text-base font-semibold text-neutral-100">
                Register Webhook Endpoint
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-neutral-400 hover:text-neutral-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 text-xs">
              <div>
                <label className="block font-medium text-neutral-300">Monitor Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Staging Paystack Receiver"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-300">Target Webhook URL</label>
                <input
                  type="url"
                  required
                  placeholder="https://api.yourdomain.com/api/webhooks/paystack"
                  value={formData.targetUrl}
                  onChange={(e) => setFormData({ ...formData, targetUrl: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none font-mono text-[11px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-neutral-300">Provider</label>
                  <select
                    value={formData.provider}
                    onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-neutral-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
                  >
                    <option value="PAYSTACK">Paystack</option>
                    <option value="STRIPE">Stripe</option>
                    <option value="GENERIC_HMAC">Generic HMAC-SHA256</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-neutral-300">Environment</label>
                  <select
                    value={formData.environment}
                    onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-neutral-100 focus:border-emerald-500 focus:outline-none cursor-pointer"
                  >
                    <option value="STAGING">Staging</option>
                    <option value="PRODUCTION">Production</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-neutral-300">
                  Webhook Signing Secret
                </label>
                <input
                  type="password"
                  required
                  placeholder="sk_test_... or whsec_..."
                  value={formData.signingSecret}
                  onChange={(e) => setFormData({ ...formData, signingSecret: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-neutral-100 placeholder-neutral-600 focus:border-emerald-500 focus:outline-none font-mono text-[11px]"
                />
                <p className="mt-1 text-[11px] text-neutral-500">
                  Encrypted via AES-256-GCM before storage. Never stored in plaintext.
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-rose-400">
                  {error}
                </div>
              )}

              <div className="mt-2 flex justify-end gap-2 border-t border-neutral-800 pt-4">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg border border-neutral-800 px-4 py-2 text-neutral-300 hover:bg-neutral-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save &amp; Protect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
