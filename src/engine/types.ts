// src/engine/types.ts
import { ProviderType } from "@prisma/client";

export type VectorSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type VectorCategory =
  | "AUTH"
  | "CRYPTO"
  | "REPLAY"
  | "HEADERS"
  | "CORS"
  | "LEAKAGE"
  | "RESILIENCE"
  | "AI_SAFETY";

export interface SyntheticEvent {
  eventId: string;
  reference: string;
  payload: Record<string, unknown>;
  rawBody: string;
}

export interface VectorContext {
  targetUrl: string;
  provider: ProviderType;
  signingSecret: string;
  timeoutMs?: number;
}

export interface VectorOutput {
  vectorCode: string;
  name: string;
  passed: boolean;
  httpStatus: number | null;
  latencyMs: number;
  errorDetails: string | null;
  remediation: string | null;
  severity?: VectorSeverity;
  category?: VectorCategory;
  standardRef?: string;
}

export interface RemediationItem {
  vectorCode: string;
  name: string;
  severity: VectorSeverity;
  category: VectorCategory;
  standardRef: string;
  issue: string;
  remediation: string;
}

export interface SeverityBreakdown {
  CRITICAL: number;
  HIGH: number;
  MEDIUM: number;
  LOW: number;
}

export interface SuiteExecutionResult {
  overallPassed: boolean;
  compositeScore: number; // 0 (Critical failure) to 100 (Hardened)
  totalLatencyMs: number;
  results: VectorOutput[];
  severityBreakdown: SeverityBreakdown;
  remediationPlan: RemediationItem[];
}
