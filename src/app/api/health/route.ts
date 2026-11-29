import { NextResponse } from "next/server";
import { isGeminiConfigured, isGroqConfigured } from "@/lib/gemini";
import { pingDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  let databaseOk = false;
  try {
    databaseOk = await pingDatabase();
  } catch {
    databaseOk = false;
  }

  const primaryAiConfigured = isGeminiConfigured();
  const backupAiConfigured = isGroqConfigured();
  const status = databaseOk ? 200 : 503;

  return NextResponse.json(
    {
      status: databaseOk ? "ok" : "degraded",
      database: databaseOk ? "connected" : "unreachable",
      aiConfigured: primaryAiConfigured || backupAiConfigured,
      backupAiConfigured,
      timestamp: new Date().toISOString(),
    },
    { status },
  );
}
