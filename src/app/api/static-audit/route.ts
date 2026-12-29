// src/app/api/static-audit/route.ts
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { runStaticSecurityAudit, SourceFileInput } from "@/engine/auditor";

export const runtime = "nodejs";

const MAX_FILES = 150;
const MAX_PAYLOAD_FILES = 50;
const MAX_FILE_BYTES = 200 * 1024; // 200 KB per file
const MAX_TOTAL_BYTES = 2 * 1024 * 1024; // 2 MB total

const IGNORED_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  ".claude",
  ".windsurf",
  "dist",
  "build",
  "coverage",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".sql",
  ".prisma",
]);

async function collectWorkspaceFiles(rootDir: string): Promise<SourceFileInput[]> {
  const resolvedRoot = path.resolve(rootDir);
  const results: SourceFileInput[] = [];
  let totalBytes = 0;

  async function walk(currentDir: string) {
    if (results.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) return;
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (results.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) break;
      const name = entry.name;

      // Never read environment or secret files
      if (name.startsWith(".env") || name.endsWith(".pem") || name.endsWith(".key")) {
        continue;
      }

      const fullPath = path.resolve(currentDir, name);
      if (!fullPath.startsWith(resolvedRoot + path.sep) && fullPath !== resolvedRoot) {
        continue;
      }

      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(name)) {
          await walk(fullPath);
        }
        continue;
      }

      const ext = path.extname(name).toLowerCase();
      const isPackageJson = name === "package.json";
      if (!isPackageJson && !ALLOWED_EXTENSIONS.has(ext)) continue;

      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > MAX_FILE_BYTES || totalBytes + stat.size > MAX_TOTAL_BYTES) {
          continue;
        }
        const content = await fs.readFile(fullPath, "utf8");
        const relativePath = path.relative(resolvedRoot, fullPath).replace(/\\/g, "/");
        results.push({ path: relativePath, content });
        totalBytes += stat.size;
      } catch {
        // Skip unreadable files
      }
    }
  }

  await walk(resolvedRoot);
  return results;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body?.mode === "workspace" ? "workspace" : "payload";

    if (mode === "workspace") {
      const allowWorkspace =
        process.env.ALLOW_WORKSPACE_SCAN === "true" ||
        process.env.NODE_ENV !== "production";

      if (!allowWorkspace) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Workspace scanning is disabled in production. Use payload mode or set ALLOW_WORKSPACE_SCAN=true in an isolated environment.",
          },
          { status: 403 }
        );
      }

      const files = await collectWorkspaceFiles(process.cwd());
      const report = runStaticSecurityAudit({ files });
      return NextResponse.json({ success: true, mode, report }, { status: 200 });
    }

    // Payload mode: audit user-supplied source snippets & optional package.json
    const rawFiles = Array.isArray(body?.files) ? body.files : [];
    const packageJson =
      typeof body?.packageJson === "string" && body.packageJson.length <= MAX_FILE_BYTES
        ? body.packageJson
        : undefined;

    if (rawFiles.length === 0 && !packageJson) {
      return NextResponse.json(
        {
          success: false,
          error: "Provide at least one source file snippet or package.json content to audit.",
        },
        { status: 400 }
      );
    }

    if (rawFiles.length > MAX_PAYLOAD_FILES) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_PAYLOAD_FILES} files per audit request.` },
        { status: 400 }
      );
    }

    let totalBytes = packageJson ? packageJson.length : 0;
    const files: SourceFileInput[] = [];
    for (const f of rawFiles) {
      if (!f || typeof f.path !== "string" || typeof f.content !== "string") continue;
      if (f.content.length > MAX_FILE_BYTES) continue;
      totalBytes += f.content.length;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { success: false, error: "Combined payload exceeds maximum allowed size (2MB)." },
          { status: 413 }
        );
      }
      files.push({ path: f.path.slice(0, 260), content: f.content });
    }

    const report = runStaticSecurityAudit({ files, packageJson });
    return NextResponse.json({ success: true, mode, report }, { status: 200 });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to run static security audit." },
      { status: 400 }
    );
  }
}

