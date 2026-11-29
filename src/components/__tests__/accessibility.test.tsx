import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { buildSampleShopPreset } from "@/domain/sampleData";
import { runStockTriage } from "@/domain/triage";
import type { PromoCampaign, ShopProfile } from "@/domain/types";
import { PosterPreview } from "../PosterPreview";
import { PromoStudio } from "../PromoStudio";
import { ShopSettingsModal } from "../ShopSettingsModal";
import { SummaryStrip } from "../SummaryStrip";
import { TriageQueue } from "../TriageQueue";

const preset = buildSampleShopPreset("grocery", new Date("2026-11-29T00:00:00Z"));
const sampleShop: ShopProfile = {
  shopId: "shop_a11y_test",
  ...preset.profile,
  updatedAt: "2026-11-29T00:00:00.000Z",
};
const sampleItems = preset.items.map((item, idx) => ({
  ...item,
  id: `item-${idx + 1}`,
  shopId: sampleShop.shopId,
  updatedAt: "2026-11-29T00:00:00.000Z",
}));
const { triaged, summary } = runStockTriage(
  sampleItems,
  sampleShop.thresholds,
  "2026-11-29",
);

const sampleCampaign: PromoCampaign = {
  id: "camp-1",
  shopId: sampleShop.shopId,
  itemIds: [triaged[0]!.id],
  itemNames: [triaged[0]!.name],
  mode: "single",
  language: "english",
  discountPercent: 20,
  originalCombinedPrice: 98,
  offerCombinedPrice: 78.4,
  validUntil: "2026-12-01",
  promo: {
    headline: "Fresh Paneer Evening Flash Offer",
    badgeText: "Freshness Deal",
    offerSummary: "20% off fresh dairy packs today only.",
    whatsappBroadcast:
      "Namaste Kothrud! Fresh Malai Paneer 200g is ₹78.40 (MRP ₹98) today at FreshBasket Corner Grocer.",
    whatsappStatus: "Save 20% on Fresh Malai Paneer today!",
    posterHeadline: "FRESH PANEER DEAL",
    posterSubheadline: "Limited chilled batch — grab yours before 10 PM",
    posterCallout: "Walk in or message on WhatsApp to reserve",
    bundleRationale: "Clears near-expiry dairy ahead of expiry while preserving positive unit margin.",
    bestSendWindow: "5:00 PM – 6:30 PM",
    suggestedDiscountPercent: 20,
  },
  modelUsed: "gemini-3.1-flash-lite",
  createdAt: "2026-11-29T09:00:00.000Z",
};

async function assertNoAxeViolations(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute visual CSS layout for color contrast; contrast is verified in CSS palette
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe("UI components and WCAG accessibility compliance", () => {
  it("renders SummaryStrip and TriageQueue with zero axe violations and working search/filter", async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn();

    const { container } = render(
      <main>
        <h1>ShopSense Test Workspace</h1>
        <SummaryStrip summary={summary} currencySymbol="₹" />
        <TriageQueue
          shop={sampleShop}
          items={triaged}
          onPromoteItem={onPromote}
          onUpdateQuantity={vi.fn(async () => {})}
          onDeleteItem={vi.fn(async () => {})}
          onNotify={vi.fn()}
        />
      </main>,
    );

    await assertNoAxeViolations(container);

    // Filter to Stockout Risk bucket
    const stockoutBtn = screen.getByRole("button", { name: /Stockout Risk/i });
    await user.click(stockoutBtn);
    expect(stockoutBtn).toHaveAttribute("aria-pressed", "true");

    // Search for a specific SKU
    await user.click(screen.getByRole("button", { name: /^All /i }));
    const searchInput = screen.getByLabelText(/Search inventory/i);
    await user.type(searchInput, "Paneer");
    expect(screen.getByText(/Malai Fresh Paneer/i)).toBeInTheDocument();
  });

  it("renders PromoStudio and PosterPreview with zero axe violations and accessible controls", async () => {
    const { container } = render(
      <main>
        <h1>Promo Studio</h1>
        <PromoStudio
          shop={sampleShop}
          items={triaged}
          preselectedItemId={triaged[0]!.id}
          activeCampaign={sampleCampaign}
          onCampaignGenerated={vi.fn()}
          onNotify={vi.fn()}
        />
      </main>,
    );

    await assertNoAxeViolations(container);
    expect(screen.getByText(/Margin Guardrail Check/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Open in WhatsApp/i }),
    ).toHaveAttribute("href", expect.stringContaining("https://wa.me/"));
  });

  it("renders PosterPreview standalone cleanly", async () => {
    const { container } = render(
      <main>
        <h1>Promo Studio</h1>
        <h2>Generated Assets</h2>
        <PosterPreview
          campaign={sampleCampaign}
          shop={sampleShop}
          onNotify={vi.fn()}
        />
      </main>,
    );
    await assertNoAxeViolations(container);
  });

  it("closes ShopSettingsModal via Escape key and passes axe accessibility checks", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <ShopSettingsModal
        shop={sampleShop}
        open={true}
        onClose={onClose}
        onSave={vi.fn(async () => {})}
      />,
    );

    await assertNoAxeViolations(container);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
