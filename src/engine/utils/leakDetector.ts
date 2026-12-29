// src/engine/utils/leakDetector.ts

export interface LeakFinding {
  kind: "STACK_TRACE" | "DB_ERROR" | "INTERNAL_PATH" | "SECRET_PATTERN" | "AI_CONFIG_EXPOSURE";
  label: string;
  redactedMatch: string;
}

interface LeakPattern {
  kind: LeakFinding["kind"];
  label: string;
  regex: RegExp;
  redactFull?: boolean;
}

const LEAK_PATTERNS: LeakPattern[] = [
  // Stack traces
  {
    kind: "STACK_TRACE",
    label: "JavaScript/Node.js stack trace",
    regex: /\bat\s+(?:[A-Za-z0-9_$.<>]+\s+\()?(?:node:|\/|[A-Za-z]:\\)[^\s)]+:\d+:\d+/i,
  },
  {
    kind: "STACK_TRACE",
    label: "Python traceback",
    regex: /Traceback \(most recent call last\)/i,
  },
  // Database / ORM internals
  {
    kind: "DB_ERROR",
    label: "Database transaction or ORM error",
    regex: /(?:DatabaseTransactionError|Lock wait timeout|PrismaClient(?:Known|Unknown|Validation)RequestError|SQLSTATE\[[0-9A-Z]+\]|syntax error at or near|pg_catalog|Sequelize\w*Error|MongoServerError)/i,
  },
  {
    kind: "DB_ERROR",
    label: "Connection/infrastructure error detail",
    regex: /\b(?:ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND)\b/i,
  },
  // Internal filesystem paths
  {
    kind: "INTERNAL_PATH",
    label: "Internal server filesystem path",
    regex: /(?:\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|\/var\/www\/[^\s"']+|C:\\Users\\[^\s"']+|\/app\/(?:src|node_modules)\/[^\s"']+)/i,
  },
  // Secrets / API tokens (always redact!)
  {
    kind: "SECRET_PATTERN",
    label: "Possible API secret or token",
    regex: /\b(?:sk_live_[A-Za-z0-9]{10,}|sk_test_[A-Za-z0-9]{10,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|whsec_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/,
    redactFull: true,
  },
  {
    kind: "SECRET_PATTERN",
    label: "Possible JWT token",
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
    redactFull: true,
  },
  // AI / environment config exposure
  {
    kind: "AI_CONFIG_EXPOSURE",
    label: "AI/environment configuration keyword exposed",
    regex: /\b(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|AWS_SECRET_ACCESS_KEY|DATABASE_URL|ENCRYPTION_MASTER_KEY|system_prompt|systemPrompt)\b/,
  },
];

function redact(value: string, redactFull?: boolean): string {
  if (redactFull || value.length > 24) {
    const prefix = value.slice(0, 6);
    return `${prefix}...[REDACTED]`;
  }
  return value;
}

/**
 * Safely converts an unknown axios response body to a bounded string for scanning.
 */
export function stringifyResponseBody(data: unknown, maxLen = 16000): string {
  if (data === null || data === undefined) return "";
  if (typeof data === "string") return data.slice(0, maxLen);
  try {
    return JSON.stringify(data).slice(0, maxLen);
  } catch {
    return String(data).slice(0, maxLen);
  }
}

/**
 * Scans HTTP response text for accidental leakage of stack traces, DB errors,
 * internal paths, secret prefixes, or AI/environment configuration keys.
 */
export function detectSensitiveLeaks(responseText: string): LeakFinding[] {
  if (!responseText) return [];
  const findings: LeakFinding[] = [];
  const seenLabels = new Set<string>();

  for (const pattern of LEAK_PATTERNS) {
    const match = responseText.match(pattern.regex);
    if (match && !seenLabels.has(pattern.label)) {
      seenLabels.add(pattern.label);
      findings.push({
        kind: pattern.kind,
        label: pattern.label,
        redactedMatch: redact(match[0], pattern.redactFull),
      });
    }
  }

  return findings;
}

