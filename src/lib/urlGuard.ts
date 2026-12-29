// src/lib/urlGuard.ts
import net from "net";

export interface UrlValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
  isLocalhost?: boolean;
}

const BLOCKED_HOSTNAMES = new Set([
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "169.254.169.254",
  "100.100.100.200",
  "0.0.0.0",
]);

function isLocalhostHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1" || lower === "[::1]";
}

function isLinkLocalOrMetadataIp(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized === "169.254.169.254" || normalized === "100.100.100.200" || normalized === "0.0.0.0") {
    return true;
  }
  if (normalized.startsWith("169.254.")) return true;
  if (normalized.startsWith("fe80:")) return true;
  if (normalized.startsWith("fd00:ec2::254")) return true;
  return false;
}

function isPrivateRfc1918Ip(ip: string): boolean {
  const normalized = ip.replace(/^\[|\]$/g, "").toLowerCase();
  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (version === 6) {
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("::ffff:")) {
      const mappedV4 = normalized.slice(7);
      if (net.isIP(mappedV4) === 4) return isPrivateRfc1918Ip(mappedV4);
    }
    return false;
  }
  return false;
}

/**
 * Validates that a user-supplied monitor target URL is safe to probe (SSRF defense).
 * Blocks non-HTTP(S) schemes, cloud metadata services, and (in production) private networks.
 */
export function validateTargetUrl(rawUrl: string): UrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      allowed: false,
      reason: "Invalid targetUrl format. Must be an absolute http:// or https:// URL.",
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      allowed: false,
      reason: `Blocked URL scheme '${parsed.protocol}'. Only http:// and https:// targets are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: "Embedded URL credentials are not permitted in target URLs.",
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const bareHost = hostname.replace(/^\[|\]$/g, "");

  if (BLOCKED_HOSTNAMES.has(bareHost) || isLinkLocalOrMetadataIp(bareHost)) {
    return {
      allowed: false,
      reason: `Target host '${hostname}' is blocked to prevent SSRF against internal or cloud metadata services.`,
    };
  }

  const isLocalhost = isLocalhostHost(bareHost);
  const allowLocal =
    process.env.ALLOW_LOCAL_TARGETS === "true" ||
    process.env.NODE_ENV !== "production";
  const allowPrivate = process.env.ALLOW_PRIVATE_TARGETS === "true";

  if (isLocalhost) {
    if (!allowLocal) {
      return {
        allowed: false,
        reason: "Localhost targets are disabled in production (set ALLOW_LOCAL_TARGETS=true only for isolated testing).",
      };
    }
    return { allowed: true, normalizedUrl: parsed.toString(), isLocalhost: true };
  }

  if (net.isIP(bareHost) !== 0 && isPrivateRfc1918Ip(bareHost) && !allowPrivate) {
    return {
      allowed: false,
      reason: `Private network address '${hostname}' is blocked to prevent SSRF.`,
    };
  }

  return { allowed: true, normalizedUrl: parsed.toString(), isLocalhost: false };
}

