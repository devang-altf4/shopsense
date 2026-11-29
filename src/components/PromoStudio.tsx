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
    defaultValidUntilDate(
      promotableItems[0] ? [promotableItems[0]] : [],
    ),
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
        onNotify("Select up to 3 items per combo bundle.");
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
          (i.status === "healthy" || i.avgDailySales >= shop.thresholds.fastMoverMinDailySales),
      ) ?? items.find((i) => i.id !== primary?.id);

    if (primary && anchor) {
      setSelectedIds([primary.id, anchor.id]);
      setDiscountPercent(
        Math.max(10, Math.min(25, primary.suggestedDiscountPercent || 15)),
      );
      setValidUntil(defaultValidUntilDate([primary, anchor]));
      onNotify(`Paired "${primary.name}" with popular anchor "${anchor.name}".`);
    }
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (selectedItems.length === 0) {
      setError("Select at least one inventory item to promote.");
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
        throw new Error(data.error || "Failed to generate promo campaign.");
      }
      onCampaignGenerated(data.campaign as PromoCampaign);
      onNotify("AI hyperlocal promotion generated and saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate promotion.",
      );
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="promo-builder-heading"
        className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="promo-builder-heading"
              className="flex items-center gap-2 text-lg font-extrabold text-slate-900"
            >
              <Megaphone
                className="h-5 w-5 text-emerald-700"
                aria-hidden="true"
              />
              AI Hyperlocal Promo &amp; Bundle Studio
            </h2>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              Select 1 near-expiry/excess item (or 2–3 items for a neighborhood
              combo) to generate ready-to-share WhatsApp &amp; countertop poster assets.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSmartBundlePair}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            Auto-Pair Smart Bundle
          </button>
        </div>

        <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Item selector */}
          <div className="lg:col-span-7">
            <fieldset>
              <legend className="text-xs font-bold uppercase tracking-wide text-slate-700">
                1. Pick Inventory to Promote (1 to 3 SKUs)
              </legend>
              <div className="mt-2 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {promotableItems.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                        checked
                          ? "border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700"
                          : "border-slate-300 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItemSelection(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-400 text-emerald-700"
                      />
                      <span className="min-w-0 flex-1 text-xs">
                        <span className="block font-bold text-slate-900">
                          {item.name}
                        </span>
                        <span className="mt-0.5 block text-slate-600">
                          {item.quantity} {item.unit} &bull; MRP{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}
                          {item.daysToExpiry !== null
                            ? ` • ${item.daysToExpiry}d expiry`
                            : ""}
                        </span>
                        <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                          {item.status.replace("_", " ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Right 5 cols: Controls + live Margin Guardrail */}
          <div className="space-y-4 lg:col-span-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="promo-discount"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Discount: {discountPercent}% OFF
                </label>
                <input
                  id="promo-discount"
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-700"
                />
                <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                  <span>5%</span>
                  <span>Zero-loss max: {guardrail.maxZeroLossDiscountPercent}%</span>
                  <span>60%</span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="promo-language"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Channel Language
                </label>
                <select
                  id="promo-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as PromoLanguage)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="english">English</option>
                  <option value="hinglish">Hinglish (WhatsApp-ready)</option>
                  <option value="hindi">Hindi (Devanagari)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="promo-valid-until"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Offer Valid Until
                </label>
                <input
                  id="promo-valid-until"
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="promo-hook"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Optional Local Hook
                </label>
                <input
                  id="promo-hook"
                  type="text"
                  maxLength={160}
                  value={customHook}
                  onChange={(e) => setCustomHook(e.target.value)}
                  placeholder="e.g., Free home drop within 1km"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Live Margin Guardrail Card */}
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                guardrail.breachesCostFloor
                  ? "border-red-300 bg-red-50 text-red-950"
                  : guardrail.breachesMinMarginFloor
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : "border-emerald-300 bg-emerald-50 text-emerald-950"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span className="flex items-center gap-1.5">
                  {guardrail.breachesCostFloor ? (
                    <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />
                  ) : guardrail.breachesMinMarginFloor ? (
                    <ShieldCheck className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  )}
                  Margin Guardrail Check
                </span>
                <span>
                  {formatMoney(combinedPrice, shop.currencySymbol)} &rarr;{" "}
                  <strong>
                    {formatMoney(guardrail.discountedPrice, shop.currencySymbol)}
                  </strong>
                </span>
              </div>
              <p className="mt-1.5 font-medium">
                Net unit profit:{" "}
                <strong>
                  {formatMoney(guardrail.profitPerUnit, shop.currencySymbol)}
                </strong>{" "}
                ({guardrail.effectiveMarginPercent}% margin vs.{" "}
                {shop.thresholds.minMarginFloorPercent}% floor).{" "}
                {guardrail.breachesCostFloor
                  ? "Below cost — use only for urgent same-day expiry cash recovery."
                  : guardrail.breachesMinMarginFloor
                    ? "Below target margin floor, still profitable."
                    : "Healthy margin preserved."}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={generating || selectedItems.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {generating
                ? "Generating Promo with Gemini AI..."
                : `Generate ${selectedItems.length > 1 ? "Combo Bundle" : "Neighborhood"} Promo`}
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
