import crypto from "crypto";
import { NextResponse } from "next/server";
import { promoGenerateRequestSchema } from "@/domain/schemas";
import {
  evaluateMarginGuardrail,
  round2,
  triageInventoryItem,
} from "@/domain/triage";
import type { PromoCampaign } from "@/domain/types";
import {
  GeminiConfigurationError,
  GeminiUpstreamError,
  generateHyperlocalPromo,
} from "@/lib/gemini";
import { getCampaignsCollection } from "@/lib/mongodb";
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
  const limit = checkRateLimit(`promo-generate:${ip}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many promo generation requests. Retry in ${limit.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = promoGenerateRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop, items } = await getOrInitializeShopWorkspace(resolved.shopId);
    const idSet = new Set(parsed.data.itemIds);
    const selectedRaw = items.filter((item) => idSet.has(item.id));

    if (selectedRaw.length === 0) {
      return jsonError(
        "Selected inventory item(s) were not found in this shop.",
        404,
      );
    }

    const selectedTriaged = selectedRaw.map((item) =>
      triageInventoryItem(item, shop.thresholds),
    );
    const combinedUnitCost = round2(
      selectedTriaged.reduce((acc, item) => acc + item.unitCost, 0),
    );
    const originalCombinedPrice = round2(
      selectedTriaged.reduce((acc, item) => acc + item.sellingPrice, 0),
    );

    const guardrail = evaluateMarginGuardrail(
      combinedUnitCost,
      originalCombinedPrice,
      parsed.data.discountPercent,
      shop.thresholds.minMarginFloorPercent,
    );

    const { promo, modelUsed } = await generateHyperlocalPromo({
      shop,
      items: selectedTriaged,
      mode: selectedTriaged.length > 1 ? "bundle" : parsed.data.mode,
      language: parsed.data.language,
      discountPercent: parsed.data.discountPercent,
      originalCombinedPrice,
      offerCombinedPrice: guardrail.discountedPrice,
      validUntil: parsed.data.validUntil,
      customHook: parsed.data.customHook,
      guardrail,
    });

    const campaign: PromoCampaign = {
      id: crypto.randomUUID(),
      shopId: resolved.shopId,
      itemIds: selectedTriaged.map((item) => item.id),
      itemNames: selectedTriaged.map((item) => item.name),
      mode: selectedTriaged.length > 1 ? "bundle" : "single",
      language: parsed.data.language,
      discountPercent: parsed.data.discountPercent,
      originalCombinedPrice,
      offerCombinedPrice: guardrail.discountedPrice,
      validUntil: parsed.data.validUntil,
      promo,
      modelUsed,
      createdAt: new Date().toISOString(),
    };

    const campaignsCol = await getCampaignsCollection();
    await campaignsCol.insertOne(campaign);

    return NextResponse.json({ campaign, guardrail }, { status: 201 });
  } catch (error) {
    if (error instanceof GeminiConfigurationError) {
      return jsonError(error.message, 503);
    }
    if (error instanceof GeminiUpstreamError) {
      return jsonError(error.message, 502);
    }
    return jsonError("Unable to generate hyperlocal promotion.", 500);
  }
}
