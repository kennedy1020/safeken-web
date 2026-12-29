// src/app/api/monitors/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encryptSecret } from "@/lib/crypto";
import { validateTargetUrl } from "@/lib/urlGuard";
import { ProviderType, MonitorEnvironment } from "@prisma/client";

interface CreateMonitorBody {
  orgId: string;
  name: string;
  targetUrl: string;
  provider: ProviderType;
  signingSecret: string;
  environment?: MonitorEnvironment;
  checkIntervalMin?: number;
}

// GET /api/monitors?orgId=...
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgId = searchParams.get("orgId");

    if (!orgId) {
      return NextResponse.json(
        { error: "Query parameter 'orgId' is required" },
        { status: 400 }
      );
    }

    const monitors = await prisma.monitor.findMany({
      where: { orgId },
      select: {
        id: true,
        name: true,
        targetUrl: true,
        provider: true,
        environment: true,
        status: true,
        lastScore: true,
        lastRunAt: true,
        checkIntervalMin: true,
        createdAt: true,
        // Omit encryptedSecret, iv, and authTag from frontend JSON
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ data: monitors }, { status: 200 });
  } catch (error: unknown) {
    console.error("[MONITOR_LIST_ERROR]:", error);
    return NextResponse.json(
      { error: "Failed to retrieve monitors" },
      { status: 500 }
    );
  }
}

// POST /api/monitors
export async function POST(req: NextRequest) {
  try {
    const body: CreateMonitorBody = await req.json();
    const {
      orgId,
      name,
      targetUrl,
      provider,
      signingSecret,
      environment = "STAGING",
      checkIntervalMin = 1440,
    } = body;

    if (!orgId || !name || !targetUrl || !provider || !signingSecret) {
      return NextResponse.json(
        { error: "Missing required monitor parameters" },
        { status: 400 }
      );
    }

    // 1. Validate target URL format and block SSRF targets
    const urlCheck = validateTargetUrl(targetUrl);
    if (!urlCheck.allowed) {
      return NextResponse.json(
        { error: urlCheck.reason || "Invalid targetUrl." },
        { status: 400 }
      );
    }

    // 2. Encrypt signing secret using AES-256-GCM
    const encrypted = encryptSecret(signingSecret);

    // 3. Persist record to database
    const monitor = await prisma.monitor.create({
      data: {
        orgId,
        name,
        targetUrl,
        provider,
        environment,
        encryptedSecret: encrypted.ciphertext,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        checkIntervalMin,
      },
      select: {
        id: true,
        name: true,
        targetUrl: true,
        provider: true,
        environment: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ data: monitor }, { status: 201 });
  } catch (error: unknown) {
    console.error("[MONITOR_CREATION_ERROR]:", error);
    return NextResponse.json(
      { error: "Failed to create monitor" },
      { status: 500 }
    );
  }
}
