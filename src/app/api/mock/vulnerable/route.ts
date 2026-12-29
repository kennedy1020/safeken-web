// src/app/api/mock/vulnerable/route.ts
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

// Track concurrent connections in memory to simulate DB lock contention
let concurrentHits = 0;

export async function POST(req: NextRequest) {
  concurrentHits++;

  try {
    // 1. Parse JSON body directly without raw body stream or HMAC verification
    const body = await req.json();

    // 2. Simulate concurrent database race condition failure under burst load
    if (concurrentHits > 2) {
      return NextResponse.json(
        {
          error: "DatabaseTransactionError: Lock wait timeout exceeded; try restarting transaction",
        },
        { status: 500 }
      );
    }

    // 3. Simulate serverless cold start / sluggish downstream queries (2.8s delay)
    await new Promise((resolve) => setTimeout(resolve, 2800));

    // 4. Return 200 OK unconditionally (even to forged or tampered requests)
    return NextResponse.json(
      {
        received: true,
        status: "processed",
        event: body.event || "unknown",
        amount: body.data?.amount ?? 0,
      },
      { status: 200 }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    concurrentHits = Math.max(0, concurrentHits - 1);
  }
}
