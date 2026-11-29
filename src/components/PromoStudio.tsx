"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { evaluateMarginGuardrail, round2 } from "@/domain/triage";
import type {
  PromoCampaign,
  PromoLanguage,
  ShopProfile,
  TriagedInventoryItem,
} from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { PosterPreview } from "./PosterPreview";
import { AnimatedNumber } from "./ui/AnimatedNumber";

interface PromoStudioProps {
  shop: ShopProfile;
  items: TriagedInventoryItem[];
  preselectedItemId: string | null;
  activeCampaign: PromoCampaign | null;
  onCampaignGenerated: (campaign: PromoCampaign) => void;
  onNotify: (message: string) => void;
}

function defaultValidUntilDate(selectedItems: TriagedInventoryItem[]): string {
  const dated = selectedItems
    .map((i) => i.expiryDate)
    .filter((d): d is string => Boolean(d))
    .sort();
  if (dated[0]) return dated[0];
  const fallback = new Date(Date.now() + 3 * 86_400_000);
  return fallback.toISOString().slice(0, 10);
}

const LANGUAGES: Array<{ key: PromoLanguage; label: string }> = [
  { key: "english", label: "English" },
  { key: "hinglish", label: "Hinglish" },
  { key: "hindi", label: "Hindi" },
];

export function PromoStudio({
  shop,
  items,
  preselectedItemId,
  activeCampaign,
  onCampaignGenerated,
  onNotify,
}: PromoStudioProps) {
  const promotableItems = useMemo(() => {
    const priorityOrder = {
      expiring_soon: 0,
      dead_stock: 1,
      healthy: 2,
      stockout_risk: 3,
    };
    return [...items].sort(
      (a, b) =>
        priorityOrder[a.status] - priorityOrder[b.status] ||
        b.priorityScore - a.priorityScore,
    );
  }, [items]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preselectedItemId) return [preselectedItemId];
    return promotableItems[0] ? [promotableItems[0].id] : [];
  });

  const [language, setLanguage] = useState<PromoLanguage>(shop.defaultLanguage);
  const [discountPercent, setDiscountPercent] = useState<number>(20);
  const [validUntil, setValidUntil] = useState<string>(() =>
    defaultValidUntilDate(promotableItems[0] ? [promotableItems[0]] : []),
  );
  const [customHook, setCustomHook] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLanguage(shop.defaultLanguage);
  }, [shop.defaultLanguage]);

  useEffect(() => {
    if (!preselectedItemId) return;
    const found = items.find((i) => i.id === preselectedItemId);
    if (!found) return;
    setSelectedIds([found.id]);
    setDiscountPercent(
      found.suggestedDiscountPercent > 0 ? found.suggestedDiscountPercent : 15,
    );
    setValidUntil(defaultValidUntilDate([found]));
  }, [preselectedItemId, items]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds],
  );

  const combinedCost = useMemo(
    () => round2(selectedItems.reduce((sum, item) => sum + item.unitCost, 0)),
    [selectedItems],
  );

  const combinedPrice = useMemo(
    () =>
      round2(selectedItems.reduce((sum, item) => sum + item.sellingPrice, 0)),
    [selectedItems],
  );

  const guardrail = useMemo(
    () =>
      evaluateMarginGuardrail(
        combinedCost,
        combinedPrice,
        discountPercent,
        shop.thresholds.minMarginFloorPercent,
      ),
    [
      combinedCost,
      combinedPrice,
      discountPercent,
      shop.thresholds.minMarginFloorPercent,
    ],
  );

  function toggleItemSelection(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((itemId) => itemId !== id) : prev;
      }
      if (prev.length >= 3) {
        onNotify("Pick up to 3 items per combo pack.");
        return prev;
      }
      const next = [...prev, id];
      const nextItems = items.filter((i) => next.includes(i.id));
      setValidUntil(defaultValidUntilDate(nextItems));
      return next;
    });
  }

  function handleSmartBundlePair() {
    const primary =
      items.find((i) => i.status === "expiring_soon") ??
      items.find((i) => i.status === "dead_stock");
    const anchor =
      items.find(
        (i) =>
          i.id !== primary?.id &&
          (i.status === "healthy" ||
            i.avgDailySales >= shop.thresholds.fastMoverMinDailySales),
      ) ?? items.find((i) => i.id !== primary?.id);

    if (primary && anchor) {
      setSelectedIds([primary.id, anchor.id]);
      setDiscountPercent(
        Math.max(10, Math.min(25, primary.suggestedDiscountPercent || 15)),
      );
      setValidUntil(defaultValidUntilDate([primary, anchor]));
      onNotify(`Smart combo paired: "${primary.name}" + "${anchor.name}".`);
    }
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (selectedItems.length === 0) {
      setError("Pick at least one item to create a promotion.");
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const response = await fetch("/api/promos/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-shop-id": shop.shopId,
        },
        body: JSON.stringify({
          itemIds: selectedItems.map((i) => i.id),
          mode: selectedItems.length > 1 ? "bundle" : "single",
          language,
          discountPercent,
          validUntil,
          customHook,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not generate promotion.");
      }
      onCampaignGenerated(data.campaign as PromoCampaign);
      onNotify("Your WhatsApp broadcast & printable shelf poster are ready.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate promotion.",
      );
    } finally {
      setGenerating(false);
    }
  }

  const marginBarWidth = Math.max(
    8,
    Math.min(100, Math.round(guardrail.effectiveMarginPercent * 2.2)),
  );

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="promo-builder-heading"
        className="overflow-hidden rounded-[28px] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]"
      >
        <div className="flex flex-col gap-3 border-b border-[#F2F2F7] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2
              id="promo-builder-heading"
              className="font-display text-lg font-bold text-[#1D1D1F]"
            >
              Build Flash Offer or Smart Combo
            </h2>
            <p className="text-xs text-[#6E6E73]">
              Pick 1–3 items, slide your offer discount, and generate instant
              WhatsApp &amp; shelf standee assets.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSmartBundlePair}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EBF4FF] px-4 py-2 text-xs font-semibold text-[#0071E3] transition hover:bg-[#DCEBFF]"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Pair Smart Combo
          </button>
        </div>

        <form
          onSubmit={handleGenerate}
          className="grid grid-cols-1 divide-y divide-[#F2F2F7] lg:grid-cols-12 lg:divide-x lg:divide-y-0"
        >
          {/* Left 7 cols */}
          <div className="p-5 sm:p-6 lg:col-span-7">
            <fieldset>
              <legend className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                1. Pick Products ({selectedIds.length}/3 selected)
              </legend>
              <div className="mt-3 grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {promotableItems.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 transition",
                        checked
                          ? "bg-[#EBF4FF] ring-2 ring-[#0071E3]"
                          : "bg-[#F5F5F7] hover:bg-[#EBEBF0]",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection(item.id)}
                        className="mt-0.5 h-4 w-4 rounded accent-[#0071E3]"
                      />
                      <span className="min-w-0 flex-1 text-xs">
                        <span className="block font-display text-sm font-bold text-[#1D1D1F]">
                          {item.name}
                        </span>
                        <span className="mt-0.5 block font-medium text-[#6E6E73]">
                          {item.quantity} {item.unit} &bull;{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}
                          {item.daysToExpiry !== null
                            ? ` • ${item.daysToExpiry}d`
                            : ""}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Right 5 cols: Guided tour target */}
          <div
            data-tour="promo-controls"
            className="space-y-4 bg-[#F5F5F7]/60 p-5 sm:p-6 lg:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="promo-discount"
                  className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  2. Discount
                </label>
                <span className="rounded-full bg-[#EBF4FF] px-2.5 py-0.5 text-xs font-bold text-[#0071E3]">
                  {discountPercent}% OFF
                </span>
              </div>
              <input
                id="promo-discount"
                type="range"
                min={5}
                max={60}
                step={5}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#0071E3]"
              />
              <div className="mt-1 flex justify-between text-[11px] font-medium text-[#6E6E73]">
                <span>5%</span>
                <span>Zero-loss max: {guardrail.maxZeroLossDiscountPercent}%</span>
                <span>60%</span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                Channel Language
              </span>
              <div
                className="mt-1.5 grid grid-cols-3 gap-1 rounded-full bg-[#E5E5EA] p-1"
                role="group"
                aria-label="Select promotion language"
              >
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.key}
                    type="button"
                    aria-pressed={language === lang.key}
                    onClick={() => setLanguage(lang.key)}
                    className={cn(
                      "rounded-full py-1.5 text-xs font-semibold transition",
                      language === lang.key
                        ? "bg-white text-[#1D1D1F] shadow-xs"
                        : "text-[#6E6E73] hover:text-[#1D1D1F]",
                    )}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="promo-valid-until"
                  className="block text-xs font-semibold text-[#6E6E73]"
                >
                  Valid Until
                </label>
                <input
                  id="promo-valid-until"
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#D2D2D7] bg-white px-3 text-xs font-semibold text-[#1D1D1F]"
                />
              </div>
              <div>
                <label
                  htmlFor="promo-hook"
                  className="block text-xs font-semibold text-[#6E6E73]"
                >
                  Local Perk (Optional)
                </label>
                <input
                  id="promo-hook"
                  type="text"
                  maxLength={160}
                  value={customHook}
                  onChange={(e) => setCustomHook(e.target.value)}
                  placeholder="Free 1km home drop"
                  className="mt-1 h-10 w-full rounded-xl border border-[#D2D2D7] bg-white px-3 text-xs text-[#1D1D1F]"
                />
              </div>
            </div>

            {/* Live Margin Guardrail Card */}
            <div
              className={cn(
                "rounded-2xl bg-white p-4 text-xs shadow-2xs ring-1",
                guardrail.breachesCostFloor
                  ? "ring-[#FF3B30]/50"
                  : guardrail.breachesMinMarginFloor
                    ? "ring-[#FF9500]/50"
                    : "ring-[#34C759]/45",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
                  {guardrail.breachesCostFloor ? (
                    <AlertTriangle
                      className="h-4 w-4 text-[#FF3B30]"
                      aria-hidden="true"
                    />
                  ) : guardrail.breachesMinMarginFloor ? (
                    <ShieldCheck
                      className="h-4 w-4 text-[#FF9500]"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-4 w-4 text-[#34C759]"
                      aria-hidden="true"
                    />
                  )}
                  Margin Guardrail Check
                </span>
                <span className="font-display font-bold text-[#6E6E73]">
                  <span className="line-through">
                    {formatMoney(combinedPrice, shop.currencySymbol)}
                  </span>{" "}
                  &rarr;{" "}
                  <AnimatedNumber
                    value={guardrail.discountedPrice}
                    prefix={shop.currencySymbol}
                    className="text-base font-bold text-[#1D1D1F]"
                  />
                </span>
              </div>

              <div
                aria-hidden="true"
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#F2F2F7]"
              >
                <div
                  style={{ width: `${marginBarWidth}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    guardrail.breachesCostFloor
                      ? "bg-[#FF3B30]"
                      : guardrail.breachesMinMarginFloor
                        ? "bg-[#FF9500]"
                        : "bg-[#34C759]",
                  )}
                />
              </div>

              <p className="mt-2 text-[11px] font-medium text-[#6E6E73]">
                Unit profit{" "}
                <strong className="text-[#1D1D1F]">
                  {formatMoney(guardrail.profitPerUnit, shop.currencySymbol)}
                </strong>{" "}
                ({guardrail.effectiveMarginPercent}% margin).{" "}
                {guardrail.breachesCostFloor
                  ? "Below cost — use for same-day cash recovery."
                  : guardrail.breachesMinMarginFloor
                    ? "Below floor, still profit-positive."
                    : "Healthy margin protected."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[#FFE5E5] px-3.5 py-2.5 text-xs font-semibold text-[#C4121A]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={generating || selectedItems.length === 0}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0077ED] disabled:opacity-55"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {generating
                ? "Generating Promo & Standee..."
                : `Generate ${selectedItems.length > 1 ? "Combo" : "Flash"} Promo`}
            </button>
          </div>
        </form>
      </section>

      {activeCampaign && (
        <section aria-labelledby="generated-assets-heading">
          <h2 id="generated-assets-heading" className="sr-only">
            Generated WhatsApp copy and printable in-store display poster
          </h2>
          <PosterPreview
            campaign={activeCampaign}
            shop={shop}
            onNotify={onNotify}
          />
        </section>
      )}
    </div>
  );
}
