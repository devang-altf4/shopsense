import { GoogleGenAI } from "@google/genai";
import {
  extractedLedgerResponseSchema,
  generatedPromoResponseSchema,
} from "@/domain/schemas";
import type {
  ExtractedLedgerItem,
  GeneratedPromoPayload,
  MarginGuardrailResult,
  PromoLanguage,
  ShopProfile,
  TriagedInventoryItem,
} from "@/domain/types";

export class GeminiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigurationError";
  }
}

export class GeminiUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiUpstreamError";
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getConfiguredGeminiModel(): string {
  const model = process.env.GEMINI_MODEL?.trim();
  if (!model) {
    throw new GeminiConfigurationError(
      "GEMINI_MODEL environment variable is not configured.",
    );
  }
  return model;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigurationError(
      "GEMINI_API_KEY is not configured on the server.",
    );
  }
  return new GoogleGenAI({ apiKey });
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  return JSON.parse(candidate);
}

function isTransientGeminiError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const status = (error as { status?: number }).status;
  if (status === 503 || status === 500 || status === 429) return true;
  const msg = error instanceof Error ? error.message : String(error);
  return /\b(503|500|UNAVAILABLE|overloaded|high demand)\b/i.test(msg);
}

async function callGeminiWithRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 2,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxRetries || !isTransientGeminiError(error)) {
        throw error;
      }
      const delayMs = 750 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt++;
    }
  }
}

const LANGUAGE_GUIDANCE: Record<PromoLanguage, string> = {
  english:
    "Write natural, crisp, neighborhood-friendly English suitable for a local Indian/community shop.",
  hinglish:
    "Write warm, natural Hinglish (Romanized Hindi + English mix) that local neighborhood customers actually read on WhatsApp.",
  hindi:
    "Write clear, friendly Hindi in Devanagari script with readable numbers and prices.",
};

export interface GeneratePromoParams {
  shop: ShopProfile;
  items: TriagedInventoryItem[];
  mode: "single" | "bundle";
  language: PromoLanguage;
  discountPercent: number;
  originalCombinedPrice: number;
  offerCombinedPrice: number;
  validUntil: string;
  customHook: string;
  guardrail: MarginGuardrailResult;
}

export async function generateHyperlocalPromo(
  params: GeneratePromoParams,
): Promise<{ promo: GeneratedPromoPayload; modelUsed: string }> {
  const ai = createGeminiClient();
  const model = getConfiguredGeminiModel();

  const itemContext = params.items.map((item) => ({
    sku: item.sku,
    name: item.name,
    category: item.category,
    quantityLeft: item.quantity,
    unit: item.unit,
    triageStatus: item.status,
    daysToExpiry: item.daysToExpiry,
    avgDailySales: item.avgDailySales,
    sellingPrice: item.sellingPrice,
  }));

  const prompt = [
    "You are ShopSense, an expert hyperlocal retail marketing assistant for independent neighborhood shops.",
    "Generate a high-converting, truthful, ready-to-share local promotion strictly grounded in the shop and inventory data below.",
    "Never invent fake certifications, unverified health claims, or prices different from the numbers provided.",
    "Never expose internal words like 'dead stock' or 'expiring trash' to customers — frame offers positively (e.g., Freshness Flash Deal, Neighborhood Value Combo, Weekend Pantry Saver, Limited Batch Offer).",
    "",
    `Language instruction: ${LANGUAGE_GUIDANCE[params.language]}`,
    `Shop Profile: ${JSON.stringify({
      name: params.shop.name,
      shopType: params.shop.shopType,
      locality: params.shop.locality,
      pickupHours: params.shop.pickupHours,
      whatsappNumber: params.shop.whatsappNumber,
      currencySymbol: params.shop.currencySymbol,
    })}`,
    `Campaign Mode: ${params.mode === "bundle" ? "Combo Bundle" : "Single Item Clearance / Feature"}`,
    `Selected Inventory: ${JSON.stringify(itemContext)}`,
    `Pricing: Original ${params.shop.currencySymbol}${params.originalCombinedPrice} -> Offer ${params.shop.currencySymbol}${params.offerCombinedPrice} (${params.discountPercent}% OFF), valid until ${params.validUntil}.`,
    `Margin Note (internal only): effective margin ${params.guardrail.effectiveMarginPercent}% (${params.guardrail.breachesCostFloor ? "below cost - urgent cash recovery" : "margin-positive"}).`,
    params.customHook
      ? `Merchant custom note to weave in: ${params.customHook}`
      : "No extra merchant note.",
    "",
    "Return ONLY a single valid JSON object (no markdown fences) with these exact keys and types:",
    JSON.stringify({
      headline: "string (short catchy offer headline, 3-120 chars)",
      badgeText: "string (short badge like 'Freshness Flash' or '20% OFF', 2-40 chars)",
      offerSummary: "string (1-sentence summary of the offer, 5-240 chars)",
      whatsappBroadcast:
        "string (ready-to-send WhatsApp message with shop name, locality, offer price, MRP, validity, and pickup/order call-to-action, 40-1000 chars)",
      whatsappStatus: "string (punchy 1-2 line WhatsApp Status caption, 15-240 chars)",
      posterHeadline: "string (bold 2-5 word poster title, 3-60 chars)",
      posterSubheadline: "string (clear supporting line for countertop poster, 5-120 chars)",
      posterCallout: "string (urgent walk-in or WhatsApp pickup callout, 5-110 chars)",
      bundleRationale:
        "string (concise business rationale explaining why this offer/bundle moves stock while protecting margin, 10-320 chars)",
      bestSendWindow: "string (recommended local send window e.g. '4:30 PM – 6:30 PM')",
      suggestedDiscountPercent: params.discountPercent,
    }),
  ].join("\n");

  try {
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.45,
          responseMimeType: "application/json",
        },
      }),
    );

    const text = response.text;
    if (!text) {
      throw new GeminiUpstreamError("Gemini returned an empty response.");
    }

    const parsedJson = extractJsonObject(text);
    const validated = generatedPromoResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new GeminiUpstreamError(
        "Gemini response did not satisfy the promo contract.",
      );
    }

    return { promo: validated.data, modelUsed: model };
  } catch (error) {
    if (
      error instanceof GeminiConfigurationError ||
      error instanceof GeminiUpstreamError
    ) {
      throw error;
    }
    throw new GeminiUpstreamError(
      "Unable to generate promotion from Gemini API right now. Please retry shortly.",
    );
  }
}

export interface ExtractLedgerParams {
  rawText: string;
  imageBase64?: string;
  imageMimeType?: "image/jpeg" | "image/png" | "image/webp";
  shopType: ShopProfile["shopType"];
  referenceIsoDate: string;
}

/**
 * Extracts structured inventory records from rough merchant notebook text or a photo of a paper stock ledger.
 */
export async function extractInventoryFromLedger(
  params: ExtractLedgerParams,
): Promise<{ items: ExtractedLedgerItem[]; modelUsed: string }> {
  const ai = createGeminiClient();
  const model = getConfiguredGeminiModel();

  const instruction = [
    "You are ShopSense's inventory digitizer for independent local shops.",
    `Shop type: ${params.shopType}. Today's reference date: ${params.referenceIsoDate}.`,
    "Extract every distinct inventory product mentioned in the merchant's notes or photo into structured JSON.",
    "Rules:",
    "- Generate concise SKU codes (e.g. LED-001) if no SKU is present.",
    "- Convert relative expiry hints like 'expires in 2 days' or 'tomorrow' into YYYY-MM-DD using today's reference date.",
    "- Use null for expiryDate if the product is non-perishable or no expiry date is mentioned.",
    "- Estimate unitCost at 75% of sellingPrice ONLY if cost is omitted, and clearly note that in confidenceNote so the merchant reviews it before saving.",
    "- Never output negative numbers or empty product names.",
    '- Return ONLY a valid JSON object shaped as: {"items":[{"sku":"LED-001","name":"string","category":"string","quantity":10,"unit":"packs","avgDailySales":2,"unitCost":50,"sellingPrice":75,"expiryDate":"YYYY-MM-DD or null","supplierName":"","confidenceNote":"string"}]}',
    params.rawText ? `\nMerchant notes:\n${params.rawText}` : "",
  ].join("\n");

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [{ text: instruction }];

  if (params.imageBase64 && params.imageMimeType) {
    parts.push({
      inlineData: {
        data: params.imageBase64,
        mimeType: params.imageMimeType,
      },
    });
  }

  try {
    const response = await callGeminiWithRetry(() =>
      ai.models.generateContent({
        model,
        contents: [{ role: "user", parts }],
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    );

    const text = response.text;
    if (!text) {
      throw new GeminiUpstreamError("Gemini returned an empty extraction response.");
    }

    const parsedJson = extractJsonObject(text);
    const validated = extractedLedgerResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new GeminiUpstreamError(
        "Extracted stock records could not be validated. Try clearer notes or image.",
      );
    }

    return { items: validated.data.items, modelUsed: model };
  } catch (error) {
    if (
      error instanceof GeminiConfigurationError ||
      error instanceof GeminiUpstreamError
    ) {
      throw error;
    }
    throw new GeminiUpstreamError(
      "Unable to parse stock notes with Gemini API right now. Please retry shortly.",
    );
  }
}
