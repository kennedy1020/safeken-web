// src/engine/auditor/chainAnalyzer.ts
import { AuditCategory, AuditFinding, MultiStepRiskChain } from "./types";

interface ChainDefinition {
  id: string;
  title: string;
  severity: "CRITICAL" | "HIGH";
  requiredCategories: AuditCategory[];
  explanation: string;
  remediationOrder: string[];
}

const CHAIN_DEFINITIONS: ChainDefinition[] = [
  {
    id: "CHAIN_PROMPT_TO_ACTION",
    title: "Indirect Prompt Injection -> Privileged Tool Execution",
    severity: "CRITICAL",
    requiredCategories: ["PROMPT_INJECTION", "EXCESSIVE_AGENCY"],
    explanation:
      "Combining untrusted data inside LLM prompts with unrestricted tool/MCP execution lets attackers steer the model into running unauthorized writes, commands, or data access.",
    remediationOrder: [
      "Lock down tool/MCP permissions to read-only or explicit allowlists with server-side authorization.",
      "Require human approval for destructive or financial tool actions.",
      "Isolate untrusted content from system instructions using strict message separation.",
    ],
  },
  {
    id: "CHAIN_LLM_AUTH_BYPASS",
    title: "Prompt Steering -> Offloaded Business/Auth Logic Bypass",
    severity: "CRITICAL",
    requiredCategories: ["PROMPT_INJECTION", "OFFLOADED_BUSINESS_LOGIC"],
    explanation:
      "When untrusted text reaches an LLM that decides permissions, refunds, or state transitions, a single manipulated response can bypass access control.",
    remediationOrder: [
      "Move authorization, pricing, and workflow state transitions into deterministic backend middleware.",
      "Separate untrusted user/document input from privileged instructions.",
    ],
  },
  {
    id: "CHAIN_LEAK_TO_AUTH_EXPLOIT",
    title: "Information/Secret Leakage -> Broken Auth or Webhook Forgery",
    severity: "CRITICAL",
    requiredCategories: ["MISCONFIG_SUPPLY_CHAIN", "AUTH_SESSION_API"],
    explanation:
      "Verbose error messages, permissive CORS/RLS, or leaked bundle secrets drastically shorten recon and pair cleanly with weak token or API auth.",
    remediationOrder: [
      "Rotate any exposed secrets and strip NEXT_PUBLIC_ prefixes from sensitive keys.",
      "Disable verbose stack traces and tighten CORS/RLS policies.",
      "Enforce strict server-side token verification and rate limiting.",
    ],
  },
  {
    id: "CHAIN_SSRF_TO_INTERNAL_ADMIN",
    title: "SSRF -> Unprotected Internal/Admin Routes",
    severity: "CRITICAL",
    requiredCategories: ["SSRF", "BROKEN_ACCESS_CONTROL"],
    explanation:
      "An unvalidated backend fetcher can pivot into internal admin/debug routes or metadata endpoints that rely on network location instead of authentication.",
    remediationOrder: [
      "Validate all outbound URLs with an SSRF guard blocking private/link-local/metadata IPs.",
      "Add explicit server-side auth and RBAC checks to every internal/admin route.",
    ],
  },
  {
    id: "CHAIN_CLIENT_CHECK_TO_LOGIC_ABUSE",
    title: "Client-Side Checks -> Financial/Workflow Business Logic Abuse",
    severity: "HIGH",
    requiredCategories: ["BROKEN_ACCESS_CONTROL", "BUSINESS_LOGIC"],
    explanation:
      "Missing server-side ownership/role guards combined with trusting client-supplied amounts, prices, or non-atomic updates enable direct account or financial tampering.",
    remediationOrder: [
      "Enforce ownership and role verification inside every mutating API handler.",
      "Recompute totals/prices server-side and wrap updates in atomic database transactions.",
    ],
  },
  {
    id: "CHAIN_BLIND_SPOT_TO_REPLAY",
    title: "Fail-Open Webhook Check -> Replay / Duplicate Execution",
    severity: "CRITICAL",
    requiredCategories: ["AI_CODE_BLIND_SPOTS", "BUSINESS_LOGIC"],
    explanation:
      "Common AI-generated shortcuts like conditional signature checks combined with check-then-act handlers allow forged and replayed events to double-process.",
    remediationOrder: [
      "Verify HMAC signatures on raw request bytes unconditionally before JSON parsing.",
      "Add atomic database uniqueness constraints for event-ID deduplication.",
    ],
  },
];

/**
 * Correlates individual static findings to highlight multi-step risk chains
 * that AI-assisted scanners and threat actors commonly prioritize.
 */
export function analyzeAttackChains(findings: AuditFinding[]): MultiStepRiskChain[] {
  const presentCategories = new Set(findings.map((f) => f.category));
  const chains: MultiStepRiskChain[] = [];

  for (const def of CHAIN_DEFINITIONS) {
    if (def.requiredCategories.every((cat) => presentCategories.has(cat))) {
      const matchedRuleIds = Array.from(
        new Set(
          findings
            .filter((f) => def.requiredCategories.includes(f.category))
            .map((f) => f.ruleId)
        )
      );
      chains.push({
        id: def.id,
        title: def.title,
        severity: def.severity,
        categories: def.requiredCategories,
        matchedRuleIds,
        explanation: def.explanation,
        remediationOrder: def.remediationOrder,
      });
    }
  }

  return chains;
}

