import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { buildSampleShopPreset } from "@/domain/sampleData";
import { runStockTriage } from "@/domain/triage";
import type { PromoCampaign, ShopProfile, TriageStatus } from "@/domain/types";
import { GuidedTour } from "../GuidedTour";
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
    bundleRationale:
      "Clears near-expiry dairy ahead of expiry while preserving positive unit margin.",
    bestSendWindow: "5:00 PM – 6:30 PM",
    suggestedDiscountPercent: 20,
  },
  modelUsed: "gemini-3-flash-preview",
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

function InteractiveTriageHarness() {
  const [filter, setFilter] = useState<TriageStatus | "all">("all");
  return (
    <main>
      <h1>ShopSense Test Workspace</h1>
      <SummaryStrip
        summary={summary}
        currencySymbol="₹"
        shop={sampleShop}
        items={triaged}
        activeFilter={filter}
        onSelectFilter={setFilter}
        onLaunchSpotlightPromo={vi.fn()}
        onNotify={vi.fn()}
      />
      <TriageQueue
        shop={sampleShop}
        items={triaged}
        statusFilter={filter}
        onStatusFilterChange={setFilter}
        onPromoteItem={vi.fn()}
        onUpdateQuantity={vi.fn(async () => {})}
        onDeleteItem={vi.fn(async () => {})}
        onNotify={vi.fn()}
      />
    </main>
  );
}

describe("UI components, guided tour, and WCAG accessibility compliance", () => {
  it("renders SummaryStrip and TriageQueue with zero axe violations and working search/filter", async () => {
    const user = userEvent.setup();
    const { container } = render(<InteractiveTriageHarness />);

    await assertNoAxeViolations(container);

    // Filter via Low Stock pill
    const lowStockBtn = screen.getByRole("button", { name: /^Low Stock \(/i });
    await user.click(lowStockBtn);
    expect(lowStockBtn).toHaveAttribute("aria-pressed", "true");

    // Reset filter and search
    await user.click(screen.getByRole("button", { name: /^All /i }));
    const searchInput = screen.getByLabelText(/Search inventory/i);
    await user.type(searchInput, "Paneer");
    expect(screen.getAllByText(/Malai Fresh Paneer/i).length).toBeGreaterThan(
      0,
    );
  });

  it("renders PromoStudio and PosterPreview with zero axe violations and no backend jargon", async () => {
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
    expect(container.textContent).not.toMatch(/mongodb|atlas|gemini-3/i);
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

  it("keeps GuidedTour open when clicking highlighted target and only closes on Skip/Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onTargetClick = vi.fn();

    const { container } = render(
      <main>
        <h1>ShopSense</h1>
        <button type="button" data-tour="step-1" onClick={onTargetClick}>
          Demo Store
        </button>
        <GuidedTour
          open={true}
          onClose={onClose}
          steps={[
            {
              id: "s1",
              sectionLabel: "Store Switcher",
              targetSelector: '[data-tour="step-1"]',
              title: "Step One",
              description: "Click here to switch stores.",
              tryHint: "Tap any store pill to swap shelves.",
              actionHint: "Click here",
            },
            {
              id: "s2",
              sectionLabel: "Promo Studio",
              targetSelector: '[data-tour="step-1"]',
              title: "Step Two",
              description: "Launch a promo next.",
              tryHint: "Slide discount and click generate.",
              actionHint: "Next click",
            },
          ]}
        />
      </main>,
    );

    await assertNoAxeViolations(container);
    expect(screen.getByText("Step One")).toBeInTheDocument();

    // Clicking the highlighted target executes its real action and does NOT close the guide
    await user.click(screen.getByRole("button", { name: "Demo Store" }));
    expect(onTargetClick).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    // Advancing steps keeps guide active
    await user.click(screen.getByRole("button", { name: /Next Step/i }));
    expect(screen.getByText("Step Two")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Explicit Skip Guide closes the tour
    await user.click(screen.getByRole("button", { name: "Skip Guide" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports compact mobile layout, collapsible tip, and Dynamic Island minimize/expand with zero axe violations", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const originalWidth = window.innerWidth;
    const originalHeight = window.innerHeight;

    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 390,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 760,
    });

    try {
      const { container } = render(
        <main>
          <h1>ShopSense Mobile</h1>
          <div data-tour="mobile-card">Shelf Health Card</div>
          <GuidedTour
            open={true}
            onClose={onClose}
            steps={[
              {
                id: "m1",
                sectionLabel: "Shelf Pulse",
                targetSelector: '[data-tour="mobile-card"]',
                title: "Compact Step One",
                description: "Short mobile walkthrough description.",
                tryHint: "Tap any filter tile below the ring.",
                actionHint: "Tap tile",
              },
              {
                id: "m2",
                sectionLabel: "Promo Studio",
                targetSelector: '[data-tour="mobile-card"]',
                title: "Compact Step Two",
                description: "Generate a margin-safe promo.",
                tryHint: "Slide discount bar.",
                actionHint: "Slide bar",
              },
            ]}
          />
        </main>,
      );

      await assertNoAxeViolations(container);

      // On mobile, "Try it live" tip starts collapsed to save vertical space
      expect(screen.queryByText(/Tap any filter tile below/i)).not.toBeInTheDocument();

      // Tapping Tip reveals it on demand
      await user.click(screen.getByRole("button", { name: /^Tip$/i }));
      expect(screen.getByText(/Tap any filter tile below/i)).toBeInTheDocument();

      // Minimizing collapses the card into the compact floating pill with zero axe violations
      await user.click(screen.getByRole("button", { name: /Minimize guided tour/i }));
      expect(screen.getByRole("button", { name: /Expand guided tour/i })).toBeInTheDocument();
      await assertNoAxeViolations(container);

      // Stepping forward works directly from the minimized pill
      await user.click(screen.getByRole("button", { name: /^Next$/i }));
      expect(screen.getByText("2/2")).toBeInTheDocument();

      // Expanding brings back the compact card on Step 2
      await user.click(screen.getByRole("button", { name: /Expand guided tour/i }));
      expect(screen.getByText("Compact Step Two")).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        value: originalWidth,
      });
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        value: originalHeight,
      });
    }
  });
});
