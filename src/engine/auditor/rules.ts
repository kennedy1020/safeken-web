// src/engine/auditor/rules.ts
import { AuditCategory, AuditCategoryMeta, StaticAuditRule } from "./types";

export const AUDIT_CATEGORIES: Record<AuditCategory, AuditCategoryMeta> = {
  BROKEN_ACCESS_CONTROL: {
    id: "BROKEN_ACCESS_CONTROL",
    label: "Broken Access Control & IDOR",
    description: "Missing object ownership checks, privilege boundaries, or server-side authorization.",
    owaspRef: "OWASP API1/API5:2023 / A01",
  },
  INJECTION_FLAW: {
    id: "INJECTION_FLAW",
    label: "Injection Flaws",
    description: "Untrusted input interpolated into SQL, NoSQL, shell command, eval, or LDAP interpreters.",
    owaspRef: "OWASP A03:2021 / CWE-89, CWE-78",
  },
  XSS_CSRF: {
    id: "XSS_CSRF",
    label: "XSS & CSRF",
    description: "Unsafe HTML rendering or weak cookie/state-change protection in browsers.",
    owaspRef: "OWASP A03:2021 / CWE-79, CWE-352",
  },
  AUTH_SESSION_API: {
    id: "AUTH_SESSION_API",
    label: "Auth, Session & API Flaws",
    description: "Weak tokens, unverified JWTs, hardcoded secrets, client-bundle key leaks, or missing rate limits.",
    owaspRef: "OWASP API2/API4:2023 / CWE-798",
  },
  SSRF: {
    id: "SSRF",
    label: "Server-Side Request Forgery (SSRF)",
    description: "Backend fetches using unvalidated user-supplied URLs that can reach internal services.",
    owaspRef: "OWASP API7:2023 / CWE-918",
  },
  MISCONFIG_SUPPLY_CHAIN: {
    id: "MISCONFIG_SUPPLY_CHAIN",
    label: "Misconfigs & Supply Chain",
    description: "Verbose stack traces, permissive CORS/TLS/RLS, exposed admin routes, or risky/unpinned packages.",
    owaspRef: "OWASP API8:2023 / A05, A06",
  },
  BUSINESS_LOGIC: {
    id: "BUSINESS_LOGIC",
    label: "Business Logic Flaws",
    description: "Client-controlled prices/amounts, negative quantities, race conditions, or skipped state checks.",
    owaspRef: "OWASP API6:2023 / CWE-840, CWE-362",
  },
  PROMPT_INJECTION: {
    id: "PROMPT_INJECTION",
    label: "Prompt Injection (Direct & Indirect)",
    description: "Mixing untrusted user input or retrieved documents into privileged LLM instructions.",
    owaspRef: "OWASP LLM01:2025",
  },
  EXCESSIVE_AGENCY: {
    id: "EXCESSIVE_AGENCY",
    label: "Excessive Agency & Tool Boundaries",
    description: "Allowing AI agents or MCP tools broad DB, shell, or network writes without server-side guardrails.",
    owaspRef: "OWASP LLM06:2025",
  },
  SYSTEM_PROMPT_LEAKAGE: {
    id: "SYSTEM_PROMPT_LEAKAGE",
    label: "System Prompt & Context Leakage",
    description: "Exposing system instructions, multi-tenant context, or internal rules via API or client code.",
    owaspRef: "OWASP LLM07:2025",
  },
  OFFLOADED_BUSINESS_LOGIC: {
    id: "OFFLOADED_BUSINESS_LOGIC",
    label: "Offloaded Business Logic",
    description: "Letting an LLM make authorization, access, pricing, or workflow state decisions.",
    owaspRef: "OWASP LLM06:2025 / CWE-863",
  },
  DATA_POISONING_API_ABUSE: {
    id: "DATA_POISONING_API_ABUSE",
    label: "Data Poisoning & Model/API Abuse",
    description: "Unvalidated RAG/vector ingestion or AI endpoints missing token budgets and rate limits.",
    owaspRef: "OWASP LLM04/LLM10:2025",
  },
  AI_CODE_BLIND_SPOTS: {
    id: "AI_CODE_BLIND_SPOTS",
    label: "AI-Generated Code Blind Spots",
    description: "Common LLM/vibe-coded shortcuts: conditional signature checks, parse-before-verify, disabled type safety.",
    owaspRef: "OWASP API2/API8:2023",
  },
};

export const STATIC_AUDIT_RULES: StaticAuditRule[] = [
  // 1. Broken Access Control & IDOR
  {
    id: "BAC_UNSCOPED_FIND_UNIQUE",
    title: "Potential IDOR: ID Lookup Without Tenant/Owner Scope",
    category: "BROKEN_ACCESS_CONTROL",
    severity: "HIGH",
    standardRef: "OWASP API1:2023 / CWE-639",
    filePattern: /\/api\/.*route\.(ts|tsx|js|jsx)$/i,
    pattern: /findUnique\s*\(\s*\{\s*where\s*:\s*\{\s*id\s*(?::|\s*\})/g,
    negativeFilePattern: /\b(session|getServerSession|auth\(|userId|orgId|tenantId|ownerId|verifyAuth)\b/,
    description:
      "A database lookup by raw record ID appears in an API route without an obvious session, userId, or orgId ownership check.",
    remediation: `Scope every record lookup by the authenticated caller's user/tenant ID (not just record ID):

const session = await requireAuth(req);
const record = await prisma.monitor.findFirst({
  where: { id: monitorId, orgId: session.orgId },
});
if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });`,
  },
  {
    id: "BAC_CLIENT_ROLE_CHECK",
    title: "Client-Side Role/Admin Check Only",
    category: "BROKEN_ACCESS_CONTROL",
    severity: "HIGH",
    standardRef: "OWASP API5:2023 / CWE-602",
    filePattern: /\.(tsx|jsx)$/i,
    pattern: /(?:user|session|profile)\??\.role\s*===\s*["']admin["']/g,
    description:
      "Admin role checks inside React/UI components only hide buttons; attackers call backend API routes directly.",
    remediation:
      "Keep UI role checks purely for display and enforce strict role/permission checks inside every server-side API route and Server Action before touching data.",
  },
  {
    id: "BAC_EXPOSED_ADMIN_ROUTE",
    title: "Admin/Internal Route Without Auth Guard Reference",
    category: "BROKEN_ACCESS_CONTROL",
    severity: "CRITICAL",
    standardRef: "OWASP API5:2023 / CWE-306",
    filePattern: /\/(?:admin|internal|debug)\/.*route\.(ts|tsx|js|jsx)$/i,
    pattern: /export\s+async\s+function\s+(?:GET|POST|PUT|PATCH|DELETE)/g,
    negativeFilePattern: /\b(requireAdmin|requireAuth|getServerSession|verifyToken|auth\(|x-api-key)\b/i,
    description:
      "An admin, internal, or debug API route defines an HTTP handler without referencing an authentication or authorization guard.",
    remediation:
      "Protect all /admin, /internal, and /debug routes with server-side authentication plus explicit RBAC role verification, or disable debug endpoints in production.",
  },

  // 2. Injection Flaws
  {
    id: "INJ_RAW_SQL_INTERPOLATION",
    title: "Unsafe Raw SQL Template Interpolation",
    category: "INJECTION_FLAW",
    severity: "CRITICAL",
    standardRef: "OWASP A03:2021 / CWE-89",
    pattern: /(?:\$queryRawUnsafe|\$executeRawUnsafe|\.query\s*\(\s*`[^`]*\$\{)/g,
    description:
      "Interpolating variables directly into raw SQL strings allows attackers to alter query logic or modify/exfiltrate data.",
    remediation: `Use parameterized queries or ORM builders instead of string interpolation:

// Prisma safe tagged template (automatically parameterized):
const rows = await prisma.$queryRaw\`SELECT id, name FROM "Monitor" WHERE "orgId" = \${orgId}\`;`,
  },
  {
    id: "INJ_SHELL_COMMAND",
    title: "Dynamic Shell Command Execution",
    category: "INJECTION_FLAW",
    severity: "CRITICAL",
    standardRef: "OWASP A03:2021 / CWE-78",
    pattern: /\b(?:exec|execSync)\s*\(\s*(?:`[^`]*\$\{|["'][^"']*["']\s*\+)/g,
    description:
      "Building shell command strings dynamically exposes the server to OS command injection.",
    remediation:
      "Replace exec/execSync with execFile/spawn using an explicit argument array and shell: false, and strictly validate all inputs against an allowlist.",
  },
  {
    id: "INJ_DYNAMIC_EVAL",
    title: "Dynamic Code Evaluation (eval / new Function)",
    category: "INJECTION_FLAW",
    severity: "CRITICAL",
    standardRef: "OWASP A03:2021 / CWE-94",
    pattern: /\b(?:eval\s*\(|new\s+Function\s*\()/g,
    description:
      "Dynamic code evaluation turns untrusted input into executable server or browser code.",
    remediation:
      "Eliminate eval() and new Function(). Use safe JSON parsing (JSON.parse) or an explicit allowlisted mapping/expression parser.",
  },
  {
    id: "INJ_NOSQL_WHERE_OR_LDAP",
    title: "Risky NoSQL $where or LDAP Filter Interpolation",
    category: "INJECTION_FLAW",
    severity: "HIGH",
    standardRef: "OWASP A03:2021 / CWE-943, CWE-90",
    pattern: /(?:\$where\s*:|searchFilter\s*=\s*`[^`]*\$\{)/g,
    description:
      "NoSQL $where expressions or interpolated LDAP filters let untrusted input modify query semantics.",
    remediation:
      "Avoid $where completely; use strict Zod schema validation to enforce primitive types (string/number) and escape special characters in LDAP filters.",
  },

  // 3. XSS & CSRF
  {
    id: "XSS_DANGEROUS_HTML",
    title: "Unsafe Raw HTML Injection Sink",
    category: "XSS_CSRF",
    severity: "HIGH",
    standardRef: "OWASP A03:2021 / CWE-79",
    pattern: /\b(?:dangerouslySetInnerHTML|innerHTML\s*=|outerHTML\s*=|document\.write\s*\(|v-html=)/g,
    negativeFilePattern: /\b(DOMPurify|sanitizeHtml|sanitize\()\b/,
    description:
      "Writing unsanitized HTML directly to the DOM enables stored or reflected Cross-Site Scripting (XSS).",
    remediation:
      "Render plain text via standard JSX/React escaping. If rich HTML is strictly required, sanitize it first with DOMPurify using a tight tag/attribute allowlist and enforce a strict Content-Security-Policy.",
  },
  {
    id: "CSRF_INSECURE_COOKIE",
    title: "Cookie Configured With Weak CSRF/Transport Flags",
    category: "XSS_CSRF",
    severity: "MEDIUM",
    standardRef: "OWASP A01:2021 / CWE-352, CWE-614",
    pattern: /sameSite\s*:\s*["']none["']/gi,
    negativeFilePattern: /secure\s*:\s*true/,
    description:
      "SameSite=None cookies without Secure=true increase CSRF and session-interception risk.",
    remediation:
      "Set session cookies to httpOnly: true, secure: true, and sameSite: 'lax' (or 'strict'), and enforce CSRF tokens / Origin header verification on state-changing routes.",
  },

  // 4. Auth, Session & API Flaws
  {
    id: "AUTH_HARDCODED_SECRET",
    title: "Hardcoded API Key or Secret Pattern",
    category: "AUTH_SESSION_API",
    severity: "CRITICAL",
    standardRef: "OWASP API2:2023 / CWE-798",
    excludeFilePattern: /mock\/(hardened|vulnerable)\/route\.ts$/i,
    pattern: /\b(?:sk_live_[A-Za-z0-9]{10,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|whsec_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})\b/g,
    redactMatch: true,
    description:
      "A live API key or signing secret pattern appears hardcoded in source code, risking theft via repo leaks or client bundles.",
    remediation:
      "Rotate the exposed key immediately, remove it from git history, load secrets strictly from server-side environment variables or a secret manager, and never commit live keys.",
  },
  {
    id: "AUTH_NEXT_PUBLIC_SECRET",
    title: "Secret-Named Env Variable Exposed to Browser Bundle",
    category: "AUTH_SESSION_API",
    severity: "CRITICAL",
    standardRef: "OWASP API2:2023 / CWE-200",
    pattern: /\bNEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|API_KEY|PRIVATE|TOKEN|PASSWORD|SERVICE_ROLE|OPENAI|ANTHROPIC|GEMINI)\b/g,
    description:
      "Variables prefixed with NEXT_PUBLIC_ are bundled into public client JavaScript and readable by any visitor.",
    remediation:
      "Remove the NEXT_PUBLIC_ prefix and access secrets only inside Server Components, Route Handlers, or backend APIs.",
  },
  {
    id: "AUTH_WEAK_JWT_OR_DECODE",
    title: "Unverified JWT Decode or Weak Secret Fallback",
    category: "AUTH_SESSION_API",
    severity: "HIGH",
    standardRef: "OWASP API2:2023 / CWE-347",
    pattern: /(?:\bjwt\.decode\s*\(|(?:JWT_SECRET|SESSION_SECRET|AUTH_SECRET)\s*\|\|\s*["'][^"']+["'])/g,
    description:
      "Using jwt.decode() skips signature verification, and hardcoded secret fallbacks allow anyone to forge valid tokens.",
    remediation:
      "Always call jwt.verify() with an explicit algorithm allowlist and fail startup loudly if JWT_SECRET/SESSION_SECRET is missing.",
  },
  {
    id: "AUTH_WEAK_RANDOM_OR_HASH",
    title: "Weak Randomness or Hash Algorithm for Security",
    category: "AUTH_SESSION_API",
    severity: "HIGH",
    standardRef: "OWASP A02:2021 / CWE-338, CWE-328",
    pattern: /(?:createHash\s*\(\s*["'](?:md5|sha1)["']\s*\)|(?:token|otp|secret|sessionId|nonce|apiKey)\s*[:=]\s*[^\n]*Math\.random\s*\()/gi,
    description:
      "MD5/SHA-1 and Math.random() are predictable or collision-prone and unsafe for passwords, tokens, OTPs, or secrets.",
    remediation:
      "Use crypto.randomBytes()/crypto.randomUUID() for tokens and OTPs, and Argon2id/scrypt/bcrypt for password hashing.",
  },

  // 5. Server-Side Request Forgery (SSRF)
  {
    id: "SSRF_UNVALIDATED_FETCH",
    title: "Outbound HTTP Request Using Request-Derived URL",
    category: "SSRF",
    severity: "HIGH",
    standardRef: "OWASP API7:2023 / CWE-918",
    pattern: /\b(?:fetch|axios(?:\.(?:get|post|put|delete|request))?)\s*\(\s*(?:req\.|body\.|query\.|searchParams\.get|url\b)/g,
    negativeFilePattern: /\b(validateTargetUrl|isAllowedUrl|urlGuard|allowlist)\b/i,
    description:
      "Outbound server requests using user-controlled URLs without validation can reach cloud metadata services or internal APIs.",
    remediation:
      "Validate outbound URLs with an explicit allowlist or SSRF guard (like src/lib/urlGuard.ts) that enforces https://, blocks link-local/metadata IPs (169.254.169.254) and private RFC1918 ranges, and disables blind redirects.",
  },

  // 6. Misconfigurations & Supply Chain
  {
    id: "MISCONFIG_VERBOSE_ERROR",
    title: "Verbose Error Message or Stack Trace Returned to Client",
    category: "MISCONFIG_SUPPLY_CHAIN",
    severity: "MEDIUM",
    standardRef: "OWASP API8:2023 / CWE-209",
    pattern: /NextResponse\.json\s*\([^;]*(?:\.stack\b|error\.message\b|err\.message\b)/g,
    description:
      "Returning raw error.message or error.stack helps automated scanners map database schemas, libraries, and internal file paths.",
    remediation:
      "Log detailed errors server-side (redacting secrets) and return generic messages like { error: 'Internal server error' } or { error: 'Bad request' } to clients.",
  },
  {
    id: "MISCONFIG_TLS_DISABLED",
    title: "TLS Certificate Verification Disabled",
    category: "MISCONFIG_SUPPLY_CHAIN",
    severity: "HIGH",
    standardRef: "OWASP A02:2021 / CWE-295",
    pattern: /(?:rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']0["'])/g,
    description:
      "Disabling TLS verification allows man-in-the-middle interception and tampering of API/webhook traffic.",
    remediation:
      "Keep TLS certificate verification enabled in all environments and install proper CA certificates instead of bypassing validation.",
  },
  {
    id: "MISCONFIG_PERMISSIVE_CORS_RLS",
    title: "Permissive CORS or Open Database RLS Policy",
    category: "MISCONFIG_SUPPLY_CHAIN",
    severity: "HIGH",
    standardRef: "OWASP API8:2023 / CWE-942, CWE-284",
    pattern: /(?:Access-Control-Allow-Origin["']?\s*[,:]\s*["']\*["']|origin\s*:\s*true\s*,\s*credentials\s*:\s*true|CREATE\s+POLICY[^\n]*USING\s*\(\s*true\s*\))/gi,
    description:
      "Wildcard CORS, credentialed origin reflection, or RLS policies using USING (true) expose private data across origins or tenants.",
    remediation:
      "Restrict CORS to an explicit static origin allowlist, never combine '*' with credentials, and scope RLS policies with auth.uid() = user_id / tenant checks.",
  },

  // 7. Business Logic Flaws
  {
    id: "BIZ_CLIENT_PRICE_AMOUNT",
    title: "Trusting Client-Supplied Financial/Privilege Fields",
    category: "BUSINESS_LOGIC",
    severity: "HIGH",
    standardRef: "OWASP API6:2023 / CWE-840",
    filePattern: /\/api\/.*route\.(ts|tsx|js|jsx)$/i,
    excludeFilePattern: /mock\/|run-suite|report|monitors/i,
    pattern: /const\s*\{[^}]*\b(?:price|totalAmount|discount|isAdmin|role|balance|credits)\b[^}]*\}\s*=\s*(?:await\s+)?req\.json\s*\(/g,
    description:
      "Reading prices, discounts, balances, or roles directly from req.json() lets attackers manipulate checkout totals or self-assign privileges.",
    remediation:
      "Recompute prices, discounts, taxes, and permissions strictly on the server from authoritative DB records, and validate quantities are positive integers (e.g., z.number().int().positive()).",
  },
  {
    id: "BIZ_CHECK_THEN_ACT_RACE",
    title: "Potential Check-Then-Act Race Condition on Deduplication/Balance",
    category: "BUSINESS_LOGIC",
    severity: "MEDIUM",
    standardRef: "OWASP API6:2023 / CWE-362",
    pattern: /if\s*\([^)]*(?:processedEvents\.has|existing|balance\s*>=)[^)]*\)\s*\{[^}]{0,180}(?:\.set\(|\.create\(|\.update\()/g,
    description:
      "Checking state before updating without a database transaction or atomic unique constraint allows double-spend or duplicate webhook execution under concurrent bursts.",
    remediation:
      "Use an atomic DB transaction or INSERT with a UNIQUE constraint (handling P2002 duplicate errors) and conditional UPDATE WHERE balance >= amount.",
  },

  // 8. Prompt Injection (Direct & Indirect)
  {
    id: "LLM_PROMPT_INJECTION_CONCAT",
    title: "Untrusted Input Interpolated Into System Prompt / Instructions",
    category: "PROMPT_INJECTION",
    severity: "HIGH",
    standardRef: "OWASP LLM01:2025",
    pattern: /role\s*:\s*["']system["'][\s\S]{0,180}content\s*:\s*`[^`]*\$\{[^}]*(?:user|input|body|query|doc|pdf|bio|comment|message|webhook|payload)/gi,
    description:
      "Interpolating untrusted user, document, or webhook text into a system prompt lets indirect/direct prompt injection override application instructions.",
    remediation:
      "Keep system prompts static and separate untrusted data into clearly delimited user/data messages. Validate outputs with a strict schema and enforce permissions outside the LLM.",
  },

  // 9. Excessive Agency & Weak Tool Boundaries
  {
    id: "LLM_EXCESSIVE_AGENCY_TOOL",
    title: "AI Tool / MCP Handler Performing Privileged Execution Directly",
    category: "EXCESSIVE_AGENCY",
    severity: "CRITICAL",
    standardRef: "OWASP LLM06:2025",
    pattern: /(?:tool|execute|handler|mcp)[\s\S]{0,160}\b(?:execSync|exec\(|\$executeRawUnsafe|deleteMany|drop\s+table|transferFunds|sendEmail)\b/gi,
    negativeFilePattern: /\b(requireApproval|allowlist|authorizeTool|humanInTheLoop)\b/i,
    description:
      "An AI tool or MCP handler appears to execute shell commands, raw SQL, deletions, or external actions without an explicit authorization or approval boundary.",
    remediation:
      "Apply least privilege to all AI tools/MCP servers: expose narrow read-only functions by default, enforce deterministic server-side authorization per tool call, and require human approval before destructive or financial actions.",
  },

  // 10. System Prompt & Context Leakage
  {
    id: "LLM_SYSTEM_PROMPT_EXPOSURE",
    title: "System Prompt or Internal Instructions Returned/Logged",
    category: "SYSTEM_PROMPT_LEAKAGE",
    severity: "MEDIUM",
    standardRef: "OWASP LLM07:2025",
    pattern: /(?:NextResponse\.json|res\.json|console\.log)\s*\([^)]*\b(?:systemPrompt|system_prompt|hiddenInstructions|internalRules)\b/gi,
    description:
      "Returning or logging systemPrompt/internal instructions can leak proprietary workflows, guardrails, or multi-tenant secrets.",
    remediation:
      "Never store secrets or authorization logic in system prompts, never return them in API payloads, and scope RAG/conversation context strictly per authenticated tenant/user.",
  },

  // 11. Offloaded Business Logic
  {
    id: "LLM_OFFLOADED_AUTH_LOGIC",
    title: "LLM Output Used for Security or Workflow Decisions",
    category: "OFFLOADED_BUSINESS_LOGIC",
    severity: "HIGH",
    standardRef: "OWASP LLM06:2025 / CWE-863",
    pattern: /if\s*\([^)]*(?:aiDecision|llmResponse|modelOutput|completion|verdict)[^)]*(?:allow|approve|isAdmin|authorized|refund|grant)/gi,
    description:
      "Allowing probabilistic LLM output to control access decisions, refunds, or state transitions lets prompt steering bypass business rules.",
    remediation:
      "Move all authorization, pricing, refund eligibility, and state-machine transitions into deterministic backend middleware and database constraints. Use LLMs only for drafting/classification hints.",
  },

  // 12. Data Poisoning & Model/API Abuse
  {
    id: "LLM_UNBOUNDED_OR_UNVALIDATED_INGEST",
    title: "LLM/Embedding Call Missing Input Size or Token Caps",
    category: "DATA_POISONING_API_ABUSE",
    severity: "MEDIUM",
    standardRef: "OWASP LLM04/LLM10:2025",
    pattern: /(?:chat\.completions\.create|messages\.create|generateContent|embeddings\.create)\s*\(\s*\{(?![\s\S]{0,400}\b(?:max_tokens|maxOutputTokens|maxTokens)\b)/g,
    description:
      "AI generation or embedding calls without explicit max token caps, rate limits, or input validation are exposed to quota exhaustion, cost spikes, and corpus poisoning.",
    remediation:
      "Set explicit max_tokens/maxOutputTokens, enforce per-user rate limits and daily cost budgets, and authenticate + sanitize all documents before indexing into RAG/vector stores.",
  },

  // 13. AI-Generated Code Blind Spots
  {
    id: "BLIND_SPOT_CONDITIONAL_SIG_CHECK",
    title: "Conditional Signature Verification (Fail-Open Risk)",
    category: "AI_CODE_BLIND_SPOTS",
    severity: "CRITICAL",
    standardRef: "OWASP API2:2023 / CWE-345",
    pattern: /if\s*\(\s*(?:sig|signature|hmac|webhookSignature)\s*\)\s*\{[^}]{0,120}(?:verify|createHmac|timingSafeEqual)/gi,
    description:
      "Wrapping webhook signature verification inside 'if (sig)' lets attackers bypass verification simply by omitting the signature header.",
    remediation:
      "Fail closed: reject requests immediately with HTTP 401 when the signature header is missing, before parsing the JSON body.",
  },
  {
    id: "BLIND_SPOT_DISABLED_TYPE_SAFETY",
    title: "Disabled TypeScript/Build Safety Guardrails",
    category: "AI_CODE_BLIND_SPOTS",
    severity: "LOW",
    standardRef: "OWASP A05:2021",
    pattern: /(?:ignoreBuildErrors\s*:\s*true|ignoreDuringBuilds\s*:\s*true|\/\/\s*@ts-nocheck)/g,
    description:
      "Suppressing type/lint checks hides broken auth guards, undefined variables, and unsafe casts common in rushed or AI-generated code.",
    remediation:
      "Enable strict TypeScript checks, fix underlying type errors instead of suppressing them, and run lint + type-check + security audits in CI.",
  },
];

