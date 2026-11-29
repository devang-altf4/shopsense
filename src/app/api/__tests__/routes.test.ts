import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_THRESHOLDS_BY_SHOP_TYPE } from "@/domain/schemas";
import type { InventoryItem, ShopProfile } from "@/domain/types";
import { clearRateLimitBuckets } from "@/lib/rateLimit";

const mockInsertOne = vi.fn();
const mockGetOrInitializeShopWorkspace = vi.fn();
const mockGenerateHyperlocalPromo = vi.fn();
const mockPingDatabase = vi.fn();

vi.mock("@/lib/mongodb", () => ({
  getCampaignsCollection: vi.fn(async () => ({
    insertOne: mockInsertOne,
  })),
  getInventoryCollection: vi.fn(async () => ({
    insertOne: mockInsertOne,
    find: () => ({
      sort: () => ({
        toArray: async () => [],
      }),
    }),
  })),
  pingDatabase: () => mockPingDatabase(),
}));

vi.mock("@/lib/shopService", () => ({
  getOrInitializeShopWorkspace: (...args: unknown[]) =>
    mockGetOrInitializeShopWorkspace(...args),
  createInventoryRecord: vi.fn(),
}));

vi.mock("@/lib/gemini", async () => {
  const actual = await vi.importActual<typeof import("@/lib/gemini")>(
    "@/lib/gemini",
  );
  return {
    ...actual,
    generateHyperlocalPromo: (...args: unknown[]) =>
      mockGenerateHyperlocalPromo(...args),
  };
});

import { GET as getHealth } from "../health/route";
import { POST as postInventory } from "../inventory/route";
import { POST as postGeneratePromo } from "../promos/generate/route";
import { GeminiConfigurationError } from "@/lib/gemini";

const MOCK_SHOP: ShopProfile = {
  shopId: "shop_test_1234",
  name: "Corner Fresh Grocer",
  shopType: "grocery",
  locality: "Kothrud, Pune",
  whatsappNumber: "+91 98230 77412",
  pickupHours: "7 AM - 10 PM",
  currencySymbol: "₹",
  defaultLanguage: "english",
  thresholds: DEFAULT_THRESHOLDS_BY_SHOP_TYPE.grocery,
  updatedAt: "2026-11-29T00:00:00.000Z",
};

const MOCK_ITEM: InventoryItem = {
  id: "item-paneer-1",
  shopId: "shop_test_1234",
  sku: "GRC-101",
  name: "Fresh Paneer 200g",
  category: "Dairy",
  quantity: 25,
  unit: "packs",
  avgDailySales: 5,
  unitCost: 70,
  sellingPrice: 100,
  expiryDate: "2026-12-01",
  supplierName: "Dairy Co-op",
  updatedAt: "2026-11-29T00:00:00.000Z",
};

describe("API routes security, validation, and promo contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRateLimitBuckets();
    mockGetOrInitializeShopWorkspace.mockResolvedValue({
      shop: MOCK_SHOP,
      items: [MOCK_ITEM],
    });
  });

  it("rejects malformed/injection x-shop-id headers with HTTP 400", async () => {
    const req = new Request("http://localhost/api/inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": '{"$ne":null}',
      },
      body: JSON.stringify({ name: "Test" }),
    });

    const res = await postInventory(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/invalid workspace/i);
  });

  it("rejects invalid inventory payloads via Zod schema validation", async () => {
    const req = new Request("http://localhost/api/inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": "shop_test_1234",
      },
      body: JSON.stringify({
        sku: "BAD-1",
        name: "X", // too short
        category: "Dairy",
        quantity: -4,
        unitCost: 50,
        sellingPrice: 0,
      }),
    });

    const res = await postInventory(req);
    expect(res.status).toBe(400);
  });

  it("generates and persists a hyperlocal promo campaign with verified margin guardrail", async () => {
    mockGenerateHyperlocalPromo.mockResolvedValue({
      modelUsed: "gemini-3.1-flash-lite",
      promo: {
        headline: "Fresh Paneer Flash Deal",
        badgeText: "Today Only",
        offerSummary: "Save 20% on Fresh Paneer 200g while fresh batch lasts.",
        whatsappBroadcast:
          "Fresh batch alert at Corner Fresh Grocer! Grab Fresh Paneer 200g at ₹80 (MRP ₹100) today.",
        whatsappStatus: "Fresh Paneer 200g now ₹80 at Corner Fresh Grocer!",
        posterHeadline: "FRESH PANEER FLASH DEAL",
        posterSubheadline: "Farm-fresh 200g packs at neighborhood savings",
        posterCallout: "Show this offer at counter or WhatsApp to reserve",
        bundleRationale: "20% discount clears near-expiry dairy while keeping 12.5% margin.",
        bestSendWindow: "5:00 PM – 6:30 PM",
        suggestedDiscountPercent: 20,
      },
    });

    const req = new Request("http://localhost/api/promos/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": "shop_test_1234",
        "x-forwarded-for": "198.51.100.7",
      },
      body: JSON.stringify({
        itemIds: ["item-paneer-1"],
        mode: "single",
        language: "english",
        discountPercent: 20,
        validUntil: "2026-12-01",
      }),
    });

    const res = await postGeneratePromo(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.campaign.offerCombinedPrice).toBe(80);
    expect(body.guardrail.effectiveMarginPercent).toBe(12.5);
    expect(mockInsertOne).toHaveBeenCalledTimes(1);
  });

  it("returns honest 503 when Gemini API key is unconfigured (never fakes AI copy)", async () => {
    mockGenerateHyperlocalPromo.mockRejectedValue(
      new GeminiConfigurationError("GEMINI_API_KEY is not configured."),
    );

    const req = new Request("http://localhost/api/promos/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": "shop_test_1234",
        "x-forwarded-for": "198.51.100.9",
      },
      body: JSON.stringify({
        itemIds: ["item-paneer-1"],
        mode: "single",
        language: "english",
        discountPercent: 15,
        validUntil: "2026-12-01",
      }),
    });

    const res = await postGeneratePromo(req);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toMatch(/GEMINI_API_KEY/i);
  });

  it("reports database connectivity cleanly on /api/health without leaking secrets", async () => {
    mockPingDatabase.mockResolvedValue(true);
    const res = await getHealth();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.database).toBe("connected");
    expect(JSON.stringify(body)).not.toContain("mongodb+srv");
  });
});
