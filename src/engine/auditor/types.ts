// src/engine/auditor/types.ts
import { VectorSeverity } from "../types";

export type AuditCategory =
  | "BROKEN_ACCESS_CONTROL"
  | "INJECTION_FLAW"
  | "XSS_CSRF"
  | "AUTH_SESSION_API"
  | "SSRF"
  | "MISCONFIG_SUPPLY_CHAIN"
  | "BUSINESS_LOGIC"
  | "PROMPT_INJECTION"
  | "EXCESSIVE_AGENCY"
  | "SYSTEM_PROMPT_LEAKAGE"
  | "OFFLOADED_BUSINESS_LOGIC"
  | "DATA_POISONING_API_ABUSE"
  | "AI_CODE_BLIND_SPOTS";

export interface AuditCategoryMeta {
  id: AuditCategory;
  label: string;
  description: string;
  owaspRef: string;
}

export interface SourceFileInput {
  path: string;
  content: string;
}

export interface StaticAuditRule {
  id: string;
  title: string;
  category: AuditCategory;
  severity: VectorSeverity;
  standardRef: string;
  /** File path filter regex (optional; runs on all code files if omitted). */
  filePattern?: RegExp;
  /** Skip files matching this regex (e.g., tests or mocks). */
  excludeFilePattern?: RegExp;
  /** Line/content pattern to detect a risky construct. */
  pattern: RegExp;
  /** If present and matches the full file (or nearby window), suppress the finding. */
  negativeFilePattern?: RegExp;
  /** If true, redact matched token heavily (for secrets/keys). */
  redactMatch?: boolean;
  /** Message explaining why this pattern is risky. */
  description: string;
  /** Actionable remediation guidance & code snippet. */
  remediation: string;
}

export interface AuditFinding {
  ruleId: string;
  title: string;
  category: AuditCategory;
  categoryLabel: string;
  severity: VectorSeverity;
  standardRef: string;
  filePath: string;
  line: number;
  evidence: string;
  description: string;
  remediation: string;
}

export interface MultiStepRiskChain {
  id: string;
  title: string;
  severity: VectorSeverity;
  categories: AuditCategory[];
  matchedRuleIds: string[];
  explanation: string;
  remediationOrder: string[];
}

export interface CategoryStatus {
  category: AuditCategory;
  label: string;
  owaspRef: string;
  findingCount: number;
  highestSeverity: VectorSeverity | null;
}

export interface StaticAuditReport {
  scannedAt: string;
  filesScanned: number;
  securityScore: number; // 0 - 100
  overallRisk: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "CLEAN";
  severityBreakdown: Record<VectorSeverity, number>;
  categorySummary: CategoryStatus[];
  attackChains: MultiStepRiskChain[];
  findings: AuditFinding[];
  remediationPlan: Array<{
    priority: number;
    severity: VectorSeverity;
    title: string;
    categoryLabel: string;
    standardRef: string;
    affectedFiles: string[];
    remediation: string;
  }>;
}

