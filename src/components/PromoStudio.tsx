"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  Megaphone,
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
import { formatMoney } from "@/lib/format";
import { PosterPreview } from "./PosterPreview";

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
      onNotify(`Smart combo created: "${primary.name}" + "${anchor.name}".`);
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
      onNotify("Your WhatsApp promo & countertop poster are ready!");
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
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="promo-builder-heading"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-950"
            >
              <Megaphone
                className="h-5 w-5 text-emerald-700"
                aria-hidden="true"
              />
              AI Hyperlocal Promo Studio
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              Pick 1 item for a flash deal, or 2–3 items for a combo pack — get
              instant WhatsApp copy &amp; a printable shelf poster.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSmartBundlePair}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-slate-900 to-emerald-900 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95"
          >
            <Layers className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Auto-Pair Smart Combo
          </button>
        </div>

        <form
          onSubmit={handleGenerate}
          className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Left 7 cols: Item Cards */}
          <div className="lg:col-span-7">
            <fieldset>
              <legend className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Step 1 &mdash; Pick Items ({selectedIds.length}/3 selected)
              </legend>
              <div className="mt-2.5 grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {promotableItems.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                        checked
                          ? "border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-600/20"
                          : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-400 text-emerald-700"
                      />
                      <span className="min-w-0 flex-1 text-xs">
                        <span className="block font-extrabold text-slate-950">
                          {item.name}
                        </span>
                        <span className="mt-0.5 block font-medium text-slate-600">
                          {item.quantity} {item.unit} &bull; MRP{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}
                          {item.daysToExpiry !== null
                            ? ` • ${item.daysToExpiry}d left`
                            : ""}
                        </span>
                        <span
                          className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            item.status === "expiring_soon"
                              ? "bg-red-100 text-red-900"
                              : item.status === "dead_stock"
                                ? "bg-violet-100 text-violet-900"
                                : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {item.status.replace("_", " ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Right 5 cols: Controls & Live Profit Guardrail */}
          <div className="space-y-4 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="promo-discount"
                  className="text-xs font-extrabold uppercase tracking-wider text-slate-700"
                >
                  Step 2 &mdash; Offer Discount
                </label>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-emerald-950">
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
                className="mt-2.5 w-full accent-emerald-700"
              />
              <div className="mt-1 flex justify-between text-[11px] font-semibold text-slate-600">
                <span>5%</span>
                <span>Zero-loss max: {guardrail.maxZeroLossDiscountPercent}%</span>
                <span>60%</span>
              </div>
            </div>

            {/* Language Pill Selector */}
            <div>
              <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                WhatsApp Language
              </span>
              <div
                className="mt-1.5 grid grid-cols-3 gap-2"
                role="group"
                aria-label="Select promotion language"
              >
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.key}
                    type="button"
                    aria-pressed={language === lang.key}
                    onClick={() => setLanguage(lang.key)}
                    className={`rounded-xl py-2 text-xs font-extrabold transition ${
                      language === lang.key
                        ? "bg-slate-950 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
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
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Valid Until
                </label>
                <input
                  id="promo-valid-until"
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="promo-hook"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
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
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Live Margin Guardrail Gauge */}
            <div
              className={`rounded-2xl border p-4 text-xs ${
                guardrail.breachesCostFloor
                  ? "border-red-300 bg-red-50 text-red-950"
                  : guardrail.breachesMinMarginFloor
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-emerald-300 bg-emerald-50 text-emerald-950"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-extrabold">
                <span className="flex items-center gap-1.5">
                  {guardrail.breachesCostFloor ? (
                    <AlertTriangle
                      className="h-4 w-4 text-red-700"
                      aria-hidden="true"
                    />
                  ) : guardrail.breachesMinMarginFloor ? (
                    <ShieldCheck
                      className="h-4 w-4 text-amber-700"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-700"
                      aria-hidden="true"
                    />
                  )}
                  Margin Guardrail Check
                </span>
                <span className="tabular-nums">
                  {formatMoney(combinedPrice, shop.currencySymbol)} &rarr;{" "}
                  <strong className="text-sm">
                    {formatMoney(guardrail.discountedPrice, shop.currencySymbol)}
                  </strong>
                </span>
              </div>

              <div
                aria-hidden="true"
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80"
              >
                <div
                  style={{ width: `${marginBarWidth}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${
                    guardrail.breachesCostFloor
                      ? "bg-red-600"
                      : guardrail.breachesMinMarginFloor
                        ? "bg-amber-500"
                        : "bg-emerald-600"
                  }`}
                />
              </div>

              <p className="mt-2 font-semibold">
                Profit/unit:{" "}
                <strong>
                  {formatMoney(guardrail.profitPerUnit, shop.currencySymbol)}
                </strong>{" "}
                ({guardrail.effectiveMarginPercent}% margin).{" "}
                {guardrail.breachesCostFloor
                  ? "Below cost — use only for same-day cash recovery."
                  : guardrail.breachesMinMarginFloor
                    ? "Below preferred floor, still profit-positive."
                    : "Healthy profit margin protected."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={generating || selectedItems.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-md shadow-emerald-900/15 transition hover:from-emerald-800 hover:to-teal-800 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {generating
                ? "Crafting WhatsApp & Poster..."
                : `Generate ${selectedItems.length > 1 ? "Combo Pack" : "Flash"} Promo`}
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
