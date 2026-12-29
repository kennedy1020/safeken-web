// src/engine/auditor/staticAuditor.ts
import { SEVERITY_ORDER } from "../utils/remediationCatalog";
import { VectorSeverity } from "../types";
import { AUDIT_CATEGORIES, STATIC_AUDIT_RULES } from "./rules";
import { analyzeAttackChains } from "./chainAnalyzer";
import {
  AuditCategory,
  AuditFinding,
  CategoryStatus,
  SourceFileInput,
  StaticAuditReport,
} from "./types";

const SEVERITY_PENALTIES: Record<VectorSeverity, number> = {
  CRITICAL: 22,
  HIGH: 12,
  MEDIUM: 6,
  LOW: 2,
};

function computeLineNumber(content: string, matchIndex: number): number {
  let line = 1;
  for (let i = 0; i < matchIndex && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

function redactSnippet(value: string, redactHeavy?: boolean): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (redactHeavy) {
    return cleaned.length > 8 ? `${cleaned.slice(0, 6)}...[REDACTED]` : "[REDACTED]";
  }
  return cleaned.length > 100 ? `${cleaned.slice(0, 97)}...` : cleaned;
}

/**
 * Audits package.json text for supply-chain and dependency-hygiene risks.
 */
function auditPackageJson(rawJson: string): AuditFinding[] {
  const findings: AuditFinding[] = [];
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return [
      {
        ruleId: "SUPPLY_CHAIN_INVALID_PACKAGE_JSON",
        title: "Invalid or Corrupted package.json",
        category: "MISCONFIG_SUPPLY_CHAIN",
        categoryLabel: AUDIT_CATEGORIES.MISCONFIG_SUPPLY_CHAIN.label,
        severity: "MEDIUM",
        standardRef: "OWASP A06:2021",
        filePath: "package.json",
        line: 1,
        evidence: "JSON parse failed",
        description: "package.json could not be parsed cleanly, preventing deterministic dependency auditing.",
        remediation: "Restore valid JSON in package.json and commit a verified lockfile (package-lock.json / pnpm-lock.yaml).",
      },
    ];
  }

  for (const section of ["dependencies", "devDependencies"] as const) {
    const deps = parsed[section];
    if (!deps || typeof deps !== "object") continue;

    for (const [name, version] of Object.entries(deps as Record<string, unknown>)) {
      if (typeof version !== "string") continue;
      const trimmed = version.trim();

      if (trimmed === "*" || trimmed === "latest" || trimmed === "") {
        findings.push({
          ruleId: "SUPPLY_CHAIN_UNPINNED_DEP",
          title: `Unpinned Dependency Version: ${name}`,
          category: "MISCONFIG_SUPPLY_CHAIN",
          categoryLabel: AUDIT_CATEGORIES.MISCONFIG_SUPPLY_CHAIN.label,
          severity: "HIGH",
          standardRef: "OWASP A06:2021 / CWE-1104",
          filePath: "package.json",
          line: 1,
          evidence: `"${name}": "${trimmed}"`,
          description:
            "Wildcard or 'latest' dependency ranges silently pull unreviewed upstream updates, increasing supply-chain attack exposure.",
          remediation: `Pin "${name}" to an explicit semver version (e.g., "^1.2.3" or exact "1.2.3") and commit your lockfile.`,
        });
      } else if (/^(?:http:\/\/|git\+|file:)/i.test(trimmed)) {
        findings.push({
          ruleId: "SUPPLY_CHAIN_UNTRUSTED_SOURCE",
          title: `Non-Registry Dependency Source: ${name}`,
          category: "MISCONFIG_SUPPLY_CHAIN",
          categoryLabel: AUDIT_CATEGORIES.MISCONFIG_SUPPLY_CHAIN.label,
          severity: "HIGH",
          standardRef: "OWASP A06:2021 / CWE-494",
          filePath: "package.json",
          line: 1,
          evidence: `"${name}": "${trimmed}"`,
          description:
            "Dependencies fetched via plain HTTP, arbitrary git URLs, or local file paths bypass registry integrity checks.",
          remediation: `Prefer verified npm registry packages with lockfile integrity hashes (sha512) instead of "${trimmed}".`,
        });
      }
    }
  }

  const scripts = parsed.scripts;
  if (scripts && typeof scripts === "object") {
    for (const [hook, cmd] of Object.entries(scripts as Record<string, unknown>)) {
      if (typeof cmd !== "string") continue;
      if (
        /^(?:preinstall|postinstall|prepare|install)$/i.test(hook) &&
        /\b(?:curl|wget|powershell|Invoke-WebRequest|bash\s+-c|eval\b|base64)\b/i.test(cmd)
      ) {
        findings.push({
          ruleId: "SUPPLY_CHAIN_SUSPICIOUS_SCRIPT",
          title: `Suspicious Lifecycle Script: ${hook}`,
          category: "MISCONFIG_SUPPLY_CHAIN",
          categoryLabel: AUDIT_CATEGORIES.MISCONFIG_SUPPLY_CHAIN.label,
          severity: "CRITICAL",
          standardRef: "OWASP A06:2021 / CWE-506",
          filePath: "package.json",
          line: 1,
          evidence: redactSnippet(`${hook}: ${cmd}`),
          description:
            "An install lifecycle script invokes network downloaders, shells, or encoded execution—a common supply-chain malware vector.",
          remediation:
            "Inspect the script manually, remove unnecessary download/exec steps during install, and run npm ci --ignore-scripts in untrusted environments.",
        });
      }
    }
  }

  return findings;
}

/**
 * Runs the defensive static audit engine across submitted source files and optional package.json.
 * Never executes submitted code and never sends offensive network traffic.
 */
export function runStaticSecurityAudit(options: {
  files: SourceFileInput[];
  packageJson?: string;
}): StaticAuditReport {
  const { files, packageJson } = options;
  const findings: AuditFinding[] = [];
  const seenKeys = new Set<string>();

  for (const file of files) {
    const normalizedPath = file.path.replace(/\\/g, "/");
    const content = file.content || "";
    if (!content.trim()) continue;

    // If package.json is passed in files list, audit it via the supply-chain analyzer
    if (/(?:^|\/)package\.json$/i.test(normalizedPath)) {
      for (const f of auditPackageJson(content)) {
        const key = `${f.ruleId}|${normalizedPath}|${f.evidence}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          findings.push({ ...f, filePath: normalizedPath });
        }
      }
      continue;
    }

    for (const rule of STATIC_AUDIT_RULES) {
      if (rule.filePattern && !rule.filePattern.test(normalizedPath)) continue;
      if (rule.excludeFilePattern && rule.excludeFilePattern.test(normalizedPath)) continue;
      if (rule.negativeFilePattern && rule.negativeFilePattern.test(content)) continue;

      const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
      const regex = new RegExp(rule.pattern.source, flags);

      let match: RegExpExecArray | null;
      let fileMatches = 0;
      while ((match = regex.exec(content)) !== null && fileMatches < 3) {
        const line = computeLineNumber(content, match.index);
        const key = `${rule.id}|${normalizedPath}|${line}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          findings.push({
            ruleId: rule.id,
            title: rule.title,
            category: rule.category,
            categoryLabel: AUDIT_CATEGORIES[rule.category].label,
            severity: rule.severity,
            standardRef: rule.standardRef,
            filePath: normalizedPath,
            line,
            evidence: redactSnippet(match[0], rule.redactMatch),
            description: rule.description,
            remediation: rule.remediation,
          });
          fileMatches++;
        }
        if (match[0].length === 0) regex.lastIndex++;
      }
    }
  }

  if (packageJson && packageJson.trim()) {
    for (const f of auditPackageJson(packageJson)) {
      const key = `${f.ruleId}|package.json|${f.evidence}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        findings.push(f);
      }
    }
  }

  // Sort findings by severity then file/line
  findings.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return a.filePath.localeCompare(b.filePath) || a.line - b.line;
  });

  const severityBreakdown: Record<VectorSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };
  for (const f of findings) {
    severityBreakdown[f.severity]++;
  }

  // Build category coverage matrix covering all 13 vulnerability categories
  const categorySummary: CategoryStatus[] = (Object.keys(AUDIT_CATEGORIES) as AuditCategory[]).map(
    (category) => {
      const catFindings = findings.filter((f) => f.category === category);
      let highestSeverity: VectorSeverity | null = null;
      for (const f of catFindings) {
        if (!highestSeverity || SEVERITY_ORDER[f.severity] < SEVERITY_ORDER[highestSeverity]) {
          highestSeverity = f.severity;
        }
      }
      return {
        category,
        label: AUDIT_CATEGORIES[category].label,
        owaspRef: AUDIT_CATEGORIES[category].owaspRef,
        findingCount: catFindings.length,
        highestSeverity,
      };
    }
  );

  // Correlate multi-step attack chains
  const attackChains = analyzeAttackChains(findings);

  // Score calculation (penalize unique rule findings + chain risk, bounded 0..100)
  const uniquePenaltyRules = new Map<string, VectorSeverity>();
  for (const f of findings) {
    const existing = uniquePenaltyRules.get(f.ruleId);
    if (!existing || SEVERITY_ORDER[f.severity] < SEVERITY_ORDER[existing]) {
      uniquePenaltyRules.set(f.ruleId, f.severity);
    }
  }
  let totalPenalty = 0;
  for (const sev of uniquePenaltyRules.values()) {
    totalPenalty += SEVERITY_PENALTIES[sev];
  }
  totalPenalty += attackChains.length * 8;
  const securityScore = Math.max(0, Math.min(100, 100 - totalPenalty));

  const overallRisk: StaticAuditReport["overallRisk"] =
    severityBreakdown.CRITICAL > 0 || attackChains.some((c) => c.severity === "CRITICAL")
      ? "CRITICAL"
      : severityBreakdown.HIGH > 0
      ? "HIGH"
      : severityBreakdown.MEDIUM > 0
      ? "MEDIUM"
      : severityBreakdown.LOW > 0
      ? "LOW"
      : "CLEAN";

  // Deduplicated prioritized remediation plan grouped by rule
  const groupedPlan = new Map<
    string,
    {
      severity: VectorSeverity;
      title: string;
      categoryLabel: string;
      standardRef: string;
      affectedFiles: Set<string>;
      remediation: string;
    }
  >();

  for (const f of findings) {
    let entry = groupedPlan.get(f.ruleId);
    if (!entry) {
      entry = {
        severity: f.severity,
        title: f.title,
        categoryLabel: f.categoryLabel,
        standardRef: f.standardRef,
        affectedFiles: new Set(),
        remediation: f.remediation,
      };
      groupedPlan.set(f.ruleId, entry);
    }
    entry.affectedFiles.add(`${f.filePath}:${f.line}`);
  }

  const remediationPlan = Array.from(groupedPlan.values())
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .map((item, idx) => ({
      priority: idx + 1,
      severity: item.severity,
      title: item.title,
      categoryLabel: item.categoryLabel,
      standardRef: item.standardRef,
      affectedFiles: Array.from(item.affectedFiles),
      remediation: item.remediation,
    }));

  return {
    scannedAt: new Date().toISOString(),
    filesScanned: files.length + (packageJson && packageJson.trim() ? 1 : 0),
    securityScore,
    overallRisk,
    severityBreakdown,
    categorySummary,
    attackChains,
    findings,
    remediationPlan,
  };
}

