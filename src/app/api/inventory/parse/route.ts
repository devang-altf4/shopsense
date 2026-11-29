import { NextResponse } from "next/server";
import { ledgerParseRequestSchema } from "@/domain/schemas";
import { getIsoDateString } from "@/domain/triage";
import {
  extractInventoryFromLedger,
  GeminiConfigurationError,
  GeminiUpstreamError,
} from "@/lib/gemini";
import { checkRateLimit, extractClientIp } from "@/lib/rateLimit";
import { getOrInitializeShopWorkspace } from "@/lib/shopService";
import {
  formatZodError,
  jsonError,
  resolveShopId,
  safeReadJson,
} from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const ip = extractClientIp(request);
  const limit = checkRateLimit(`ledger-parse:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many scan requests. Retry in ${limit.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = ledgerParseRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    const result = await extractInventoryFromLedger({
      rawText: parsed.data.rawText,
      imageBase64: parsed.data.imageBase64,
      imageMimeType: parsed.data.imageMimeType,
      shopType: shop.shopType,
      referenceIsoDate: getIsoDateString(),
    });

    return NextResponse.json({
      items: result.items,
      modelUsed: result.modelUsed,
    });
  } catch (error) {
    if (error instanceof GeminiConfigurationError) {
      return jsonError(error.message, 503);
    }
    if (error instanceof GeminiUpstreamError) {
      return jsonError(error.message, 502);
    }
    return jsonError("Unable to extract inventory items from notes.", 500);
  }
}
