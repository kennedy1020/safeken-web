// src/app/api/monitors/[monitorId]/history/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ monitorId: string }> }
) {
  try {
    const { monitorId } = await params;
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "10", 10);

    const history = await prisma.testRun.findMany({
      where: { monitorId },
      include: {
        vectorResults: {
          select: {
            vectorCode: true,
            name: true,
            passed: true,
            httpStatus: true,
            latencyMs: true,
            errorDetails: true,
            remediation: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 50),
    });

    return NextResponse.json({ data: history }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[MONITOR_HISTORY_ERROR]:", error);
    return NextResponse.json(
      { error: `Failed to retrieve execution history: ${message}` },
      { status: 500 }
    );
  }
}
