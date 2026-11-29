import { describe, expect, it } from "vitest";
import {
  buildReorderCsv,
  escapeCsvField,
  neutralizeCsvCell,
  parseInventoryCsv,
} from "../csv";
import { DEFAULT_THRESHOLDS_BY_SHOP_TYPE } from "../schemas";
import { runStockTriage } from "../triage";
import type { InventoryItem } from "../types";

describe("CSV parser, exporter, and formula-injection protection", () => {
  it("neutralizes dangerous leading spreadsheet formula prefixes on export", () => {
    expect(neutralizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(neutralizeCsvCell("+SUM(A1:A10)")).toBe("'+SUM(A1:A10)");
    expect(neutralizeCsvCell("-1+1")).toBe("'-1+1");
    expect(neutralizeCsvCell("@HYPERLINK(\"http://evil\")")).toBe(
      "'@HYPERLINK(\"http://evil\")",
    );
    expect(escapeCsvField("Paneer, Fresh 200g")).toBe('"Paneer, Fresh 200g"');
  });

  it("parses valid CSV with alias headers, quoted commas, BOM, and strips injection prefixes", () => {
    const csv = [
      "\uFEFFcode,product_name,dept,qty,uom,daily_sales,cost,mrp,expiry,vendor",
      'GRC-01,"Fresh Paneer, 200g",Dairy,24,packs,5,70,95,2026-12-03,=Sahyadri Dairy',
      'GRC-02,Atta 5kg,Staples,10,bags,8,220,265,none,+Annapurna Mills',
    ].join("\n");

    const result = parseInventoryCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.name).toBe("Fresh Paneer, 200g");
    expect(result.items[0]?.supplierName).toBe("Sahyadri Dairy");
    expect(result.items[1]?.expiryDate).toBeNull();
    expect(result.items[1]?.supplierName).toBe("Annapurna Mills");
  });

  it("reports row-level validation errors for bad dates and negative stock", () => {
    const csv = [
      "sku,name,category,quantity,unit,avg_daily_sales,unit_cost,selling_price,expiry_date",
      "BAD-1,Milk Pack,Dairy,-5,packs,4,50,60,2026-02-31",
    ].join("\n");

    const result = parseInventoryCsv(csv);
    expect(result.items).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.rowNumber).toBe(2);
  });

  it("builds a formula-safe reorder CSV containing only stockout-risk SKUs", () => {
    const items: InventoryItem[] = [
      {
        id: "1",
        shopId: "s1",
        sku: "FAST-1",
        name: "Toned Milk 1L",
        category: "Dairy",
        quantity: 10,
        unit: "pouches",
        avgDailySales: 20,
        unitCost: 50,
        sellingPrice: 56,
        expiryDate: "2026-12-20",
        supplierName: "=EvilSupplier",
        updatedAt: "2026-11-29T00:00:00.000Z",
      },
      {
        id: "2",
        shopId: "s1",
        sku: "SAFE-1",
        name: "Oats 500g",
        category: "Breakfast",
        quantity: 25,
        unit: "packs",
        avgDailySales: 2,
        unitCost: 110,
        sellingPrice: 150,
        expiryDate: "2027-04-01",
        supplierName: "SafeVendor",
        updatedAt: "2026-11-29T00:00:00.000Z",
      },
    ];

    const { triaged } = runStockTriage(
      items,
      DEFAULT_THRESHOLDS_BY_SHOP_TYPE.grocery,
      "2026-11-29",
    );
    const reorderCsv = buildReorderCsv(triaged);
    const lines = reorderCsv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("FAST-1");
    expect(lines[1]).toContain("'=EvilSupplier");
    expect(reorderCsv).not.toContain("SAFE-1");
  });
});
