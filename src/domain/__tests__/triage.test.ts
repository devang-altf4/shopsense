import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS_BY_SHOP_TYPE } from "../schemas";
import {
  calculateDaysDifference,
  evaluateMarginGuardrail,
  runStockTriage,
  triageInventoryItem,
} from "../triage";
import type { InventoryItem } from "../types";

const REF_DATE = "2026-11-29";
const GROCERY_THRESHOLDS = DEFAULT_THRESHOLDS_BY_SHOP_TYPE.grocery;

function makeItem(overrides: Partial<InventoryItem>): InventoryItem {
  return {
    id: "item-1",
    shopId: "test-shop",
    sku: "GRC-001",
    name: "Fresh Paneer 200g",
    category: "Dairy",
    quantity: 20,
    unit: "packs",
    avgDailySales: 4,
    unitCost: 70,
    sellingPrice: 100,
    expiryDate: "2026-12-20",
    supplierName: "Local Dairy",
    updatedAt: "2026-11-29T00:00:00.000Z",
    ...overrides,
  };
}

describe("stock triage domain engine", () => {
  it("computes calendar day differences accurately across month boundaries", () => {
    expect(calculateDaysDifference("2026-12-02", "2026-11-29")).toBe(3);
    expect(calculateDaysDifference("2026-11-29", "2026-11-29")).toBe(0);
    expect(calculateDaysDifference("2026-11-27", "2026-11-29")).toBe(-2);
  });

  it("classifies near-expiry stock and calculates excess units and capital at risk", () => {
    const item = makeItem({
      quantity: 28,
      avgDailySales: 5,
      unitCost: 70,
      sellingPrice: 100,
      expiryDate: "2026-12-01", // 2 days from REF_DATE
    });

    const result = triageInventoryItem(item, GROCERY_THRESHOLDS, REF_DATE);
    expect(result.status).toBe("expiring_soon");
    expect(result.urgency).toBe("critical");
    expect(result.daysToExpiry).toBe(2);
    // Projected sell-through = floor(5 * 2) = 10 -> excess = 18
    expect(result.excessUnitsBeforeExpiry).toBe(18);
    // <= 2 days uses full quantity at risk (28 * 70 = 1960)
    expect(result.capitalAtRisk).toBe(1960);
    expect(result.suggestedDiscountPercent).toBeGreaterThanOrEqual(15);
  });

  it("classifies fast-moving items running below lead time as stockout_risk with exact reorder qty", () => {
    const item = makeItem({
      name: "Whole Wheat Atta 5kg",
      quantity: 12,
      avgDailySales: 10,
      unitCost: 220,
      sellingPrice: 270,
      expiryDate: "2027-03-01",
    });

    const result = triageInventoryItem(item, GROCERY_THRESHOLDS, REF_DATE);
    expect(result.status).toBe("stockout_risk");
    expect(result.urgency).toBe("critical"); // 1.2 days of supply <= 1.5
    expect(result.daysOfSupply).toBe(1.2);
    // targetReorderCoverDays = 14 -> 14 * 10 - 12 = 128
    expect(result.recommendedReorderQty).toBe(128);
  });

  it("classifies stagnant zero-sales inventory as dead_stock", () => {
    const item = makeItem({
      name: "Organic Quinoa 500g",
      quantity: 30,
      avgDailySales: 0,
      unitCost: 175,
      sellingPrice: 275,
      expiryDate: "2027-05-01",
    });

    const result = triageInventoryItem(item, GROCERY_THRESHOLDS, REF_DATE);
    expect(result.status).toBe("dead_stock");
    expect(result.daysOfSupply).toBeNull();
    expect(result.capitalAtRisk).toBe(5250);
    expect(result.suggestedDiscountPercent).toBeGreaterThan(0);
  });

  it("classifies well-balanced inventory as healthy", () => {
    const item = makeItem({
      quantity: 20,
      avgDailySales: 2, // 10 days of supply (< 45 dead threshold, < 5 fast-mover min)
      expiryDate: "2027-02-28",
    });

    const result = triageInventoryItem(item, GROCERY_THRESHOLDS, REF_DATE);
    expect(result.status).toBe("healthy");
    expect(result.recommendedReorderQty).toBe(0);
    expect(result.capitalAtRisk).toBe(0);
  });

  it("runs single-pass triage, ranks by priorityScore, and aggregates summary accurately", () => {
    const items = [
      makeItem({
        id: "healthy-1",
        quantity: 15,
        avgDailySales: 2,
        expiryDate: "2027-02-20",
      }),
      makeItem({
        id: "expiring-1",
        quantity: 20,
        avgDailySales: 3,
        unitCost: 50,
        sellingPrice: 80,
        expiryDate: "2026-12-01",
      }),
      makeItem({
        id: "stockout-1",
        quantity: 6,
        avgDailySales: 8,
        unitCost: 100,
        sellingPrice: 130,
        expiryDate: "2027-04-01",
      }),
      makeItem({
        id: "dead-1",
        quantity: 40,
        avgDailySales: 0.2,
        unitCost: 200,
        sellingPrice: 300,
        expiryDate: "2027-06-01",
      }),
    ];

    const { triaged, summary } = runStockTriage(
      items,
      GROCERY_THRESHOLDS,
      REF_DATE,
    );

    expect(triaged).toHaveLength(4);
    expect(triaged[0]?.id).toBe("expiring-1");
    expect(summary.totalSkus).toBe(4);
    expect(summary.expiringCount).toBe(1);
    expect(summary.stockoutRiskCount).toBe(1);
    expect(summary.deadStockCount).toBe(1);
    expect(summary.healthyCount).toBe(1);
    expect(summary.reorderLineCount).toBe(1);
    expect(summary.deadStockCapitalTiedUp).toBe(8000);
  });

  it("evaluates margin guardrails transparently", () => {
    // Cost 70, Price 100, Discount 20% -> Offer 80, Profit 10, Margin 12.5%
    const safe = evaluateMarginGuardrail(70, 100, 20, 10);
    expect(safe.discountedPrice).toBe(80);
    expect(safe.profitPerUnit).toBe(10);
    expect(safe.effectiveMarginPercent).toBe(12.5);
    expect(safe.breachesCostFloor).toBe(false);
    expect(safe.breachesMinMarginFloor).toBe(false);
    expect(safe.maxZeroLossDiscountPercent).toBe(30);

    // Discount 40% -> Offer 60 < Cost 70 -> breaches cost floor
    const belowCost = evaluateMarginGuardrail(70, 100, 40, 10);
    expect(belowCost.discountedPrice).toBe(60);
    expect(belowCost.profitPerUnit).toBe(-10);
    expect(belowCost.breachesCostFloor).toBe(true);
    expect(belowCost.breachesMinMarginFloor).toBe(true);
  });
});
