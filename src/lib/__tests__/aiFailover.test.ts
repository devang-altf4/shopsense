import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_THRESHOLDS_BY_SHOP_TYPE } from "@/domain/schemas";
import { evaluateMarginGuardrail, triageInventoryItem } from "@/domain/triage";
import type { ShopProfile } from "@/domain/types";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: (...args: unknown[]) => mockGenerateContent(...args),
    };
  },
}));

import {
  GeminiConfigurationError,
  generateHyperlocalPromo,
} from "../gemini";

const SHOP: ShopProfile = {
  shopId: "shop_failover_1",
  name: "FreshBasket Corner Grocer",
  shopType: "grocery",
  locality: "Kothrud, Pune",
  whatsappNumber: "+91 98230 77412",
  pickupHours: "7 AM - 10 PM",
  currencySymbol: "₹",
  defaultLanguage: "hinglish",
  thresholds: DEFAULT_THRESHOLDS_BY_SHOP_TYPE.grocery,
  updatedAt: "2026-11-29T00:00:00.000Z",
};

const TRIAGED_ITEM = triageInventoryItem(
  {
    id: "i1",
    shopId: SHOP.shopId,
    sku: "GRC-101",
    name: "Malai Fresh Paneer 200g",
    category: "Dairy",
    quantity: 25,
    unit: "packs",
    avgDailySales: 5,
    unitCost: 70,
    sellingPrice: 100,
    expiryDate: "2026-12-01",
    supplierName: "Dairy Co-op",
    updatedAt: "2026-11-29T00:00:00.000Z",
  },
  SHOP.thresholds,
  "2026-11-29",
);

const GUARDRAIL = evaluateMarginGuardrail(70, 100, 20, 8);

describe("AI provider failover (Gemini primary -> Groq backup)", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  it("fails over cleanly to Groq backup provider when Gemini throws 503", async () => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    process.env.GEMINI_MODEL = "gemini-3-flash-preview";
    process.env.GROQ_API_KEY = "gsk_test_backup_key";
    process.env.GROQ_MODEL = "qwen/qwen3.8-27b";

    mockGenerateContent.mockRejectedValue(
      Object.assign(new Error("503 UNAVAILABLE"), { status: 503 }),
    );

    const mockGroqPromo = {
      headline: "Fresh Paneer Evening Flash Deal",
      badgeText: "20% OFF",
      offerSummary: "Save 20% on fresh paneer packs today.",
      whatsappBroadcast:
        "Namaste Kothrud! Grab Fresh Malai Paneer 200g at ₹80 (MRP ₹100) today at FreshBasket Corner Grocer!",
      whatsappStatus: "Fresh Paneer 200g now ₹80 at FreshBasket!",
      posterHeadline: "FRESH PANEER DEAL",
      posterSubheadline: "Limited chilled batch at neighborhood price",
      posterCallout: "Walk in or message on WhatsApp to reserve",
      bundleRationale:
        "20% discount moves near-expiry stock while keeping 12.5% margin.",
      bestSendWindow: "5:00 PM – 6:30 PM",
      suggestedDiscountPercent: 20,
    };

    const fetchSpy = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(mockGroqPromo) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const result = await generateHyperlocalPromo({
      shop: SHOP,
      items: [TRIAGED_ITEM],
      mode: "single",
      language: "hinglish",
      discountPercent: 20,
      originalCombinedPrice: 100,
      offerCombinedPrice: 80,
      validUntil: "2026-12-01",
      customHook: "",
      guardrail: GUARDRAIL,
    });

    expect(result.modelUsed).toBe("groq:qwen/qwen3.8-27b");
    expect(result.promo.headline).toBe(mockGroqPromo.headline);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("throws GeminiConfigurationError when neither primary nor backup API key is configured", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;

    await expect(
      generateHyperlocalPromo({
        shop: SHOP,
        items: [TRIAGED_ITEM],
        mode: "single",
        language: "english",
        discountPercent: 20,
        originalCombinedPrice: 100,
        offerCombinedPrice: 80,
        validUntil: "2026-12-01",
        customHook: "",
        guardrail: GUARDRAIL,
      }),
    ).rejects.toBeInstanceOf(GeminiConfigurationError);
  });
});
