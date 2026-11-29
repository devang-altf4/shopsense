import { NextResponse } from "next/server";
import { z } from "zod";
import { samplePresetSchema } from "@/domain/schemas";
import { runStockTriage } from "@/domain/triage";
import { seedShopWithPreset } from "@/lib/shopService";
import {
  formatZodError,
  jsonError,
  resolveShopId,
  safeReadJson,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const seedRequestSchema = z.object({
  preset: samplePresetSchema,
});

export async function POST(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = seedRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop, items } = await seedShopWithPreset(
      resolved.shopId,
      parsed.data.preset,
    );
    const { triaged, summary } = runStockTriage(items, shop.thresholds);
    return NextResponse.json({ shop, items: triaged, summary });
  } catch {
    return jsonError("Unable to load sample shop preset.", 500);
  }
}
