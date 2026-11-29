import { describe, expect, it } from "vitest";
import { buildSampleShopPreset } from "@/domain/sampleData";
import { runStockTriage } from "@/domain/triage";
import type { PromoCampaign, ShopProfile } from "@/domain/types";
import {
  buildPosterSvgMarkup,
  buildReorderWhatsAppText,
  buildWhatsAppShareUrl,
  formatMoney,
  formatShortDate,
} from "../format";

const preset = buildSampleShopPreset("grocery", new Date("2026-11-29T00:00:00Z"));
const shop: ShopProfile = {
  shopId: "shop_fmt_test",
  ...preset.profile,
  updatedAt: "2026-11-29T00:00:00.000Z",
};

describe("formatting, WhatsApp share, and SVG poster helpers", () => {
  it("formats Indian currency and dates cleanly", () => {
    expect(formatMoney(1960, "₹")).toBe("₹1,960");
    expect(formatMoney(78.4, "₹")).toBe("₹78.40");
    expect(formatShortDate(null)).toBe("Non-perishable");
    expect(formatShortDate("2026-12-05")).toContain("Dec");
  });

  it("constructs valid encoded WhatsApp share links with or without phone numbers", () => {
    const withPhone = buildWhatsAppShareUrl("Save 20% today!", "+91 98230 77412");
    expect(withPhone).toBe("https://wa.me/919823077412?text=Save%2020%25%20today!");

    const noPhone = buildWhatsAppShareUrl("Hello neighbors!");
    expect(noPhone).toBe("https://wa.me/?text=Hello%20neighbors!");
  });

  it("generates supplier reorder WhatsApp text only for stockout-risk items", () => {
    const items = preset.items.map((item, idx) => ({
      ...item,
      id: `item-${idx}`,
      shopId: shop.shopId,
      updatedAt: "2026-11-29T00:00:00.000Z",
    }));
    const { triaged } = runStockTriage(items, shop.thresholds, "2026-11-29");
    const msg = buildReorderWhatsAppText(shop, triaged);
    expect(msg).toContain("Restock Order");
    expect(msg).toContain("Toned Milk Pouch");
    expect(msg).not.toContain("Organic Quinoa");
  });

  it("escapes XML special characters inside generated SVG posters (XSS-safe)", () => {
    const campaign: PromoCampaign = {
      id: "camp-xss",
      shopId: shop.shopId,
      itemIds: ["1"],
      itemNames: ["<script>alert(1)</script> & Paneer"],
      mode: "single",
      language: "english",
      discountPercent: 25,
      originalCombinedPrice: 100,
      offerCombinedPrice: 75,
      validUntil: "2026-12-01",
      promo: {
        headline: "Deal",
        badgeText: "Flash <Deal>",
        offerSummary: "Save",
        whatsappBroadcast: "Broadcast message text long enough",
        whatsappStatus: "Short status",
        posterHeadline: "BIG <SALE> & MORE",
        posterSubheadline: "Fresh batch",
        posterCallout: "Visit counter",
        bundleRationale: "Moves stock",
        bestSendWindow: "5 PM",
        suggestedDiscountPercent: 25,
      },
      modelUsed: "gemini-3.1-flash-lite",
      createdAt: "2026-11-29T00:00:00.000Z",
    };

    const svg = buildPosterSvgMarkup(campaign, shop);
    expect(svg).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; Paneer");
    expect(svg).not.toContain("<script>");
  });
});
