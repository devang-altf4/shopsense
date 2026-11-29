"use client";

import {
  AlertTriangle,
  ArrowRight,
  Download,
  MessageSquare,
  Package,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { buildReorderCsv } from "@/domain/csv";
import { round2 } from "@/domain/triage";
import type {
  ShopProfile,
  TriageStatus,
  TriageSummary,
  TriagedInventoryItem,
} from "@/domain/types";
import { cn } from "@/lib/cn";
import { buildReorderWhatsAppText, formatMoney } from "@/lib/format";
import { AnimatedNumber } from "./ui/AnimatedNumber";

interface SummaryStripProps {
  summary: TriageSummary;
  currencySymbol: string;
  shop?: ShopProfile;
  items?: TriagedInventoryItem[];
  activeFilter?: TriageStatus | "all";
  onSelectFilter?: (filter: TriageStatus | "all") => void;
  onLaunchSpotlightPromo?: (item: TriagedInventoryItem) => void;
  onNotify?: (message: string) => void;
}

const RING_RADIUS = 62;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function SummaryStrip({
  summary,
  currencySymbol,
  shop,
  items = [],
  activeFilter = "all",
  onSelectFilter,
  onLaunchSpotlightPromo,
  onNotify,
}: SummaryStripProps) {
  const total = Math.max(summary.totalSkus, 1);

  const healthScore =
    summary.totalSkus === 0
      ? 100
      : Math.round(
          ((summary.healthyCount * 1 +
            summary.deadStockCount * 0.45 +
            summary.stockoutRiskCount * 0.4 +
            summary.expiringCount * 0.15) /
            summary.totalSkus) *
            100,
        );

  const healthLabel =
    healthScore >= 75
      ? "Optimal Shelf"
      : healthScore >= 50
        ? "Needs Attention"
        : "Action Needed";

  // Apple System Colors for the Radial Ring
  const rawSegments: Array<{
    id: TriageStatus;
    count: number;
    color: string;
  }> = [
    { id: "healthy", count: summary.healthyCount, color: "#34C759" },
    { id: "stockout_risk", count: summary.stockoutRiskCount, color: "#FF9500" },
    { id: "expiring_soon", count: summary.expiringCount, color: "#FF3B30" },
    { id: "dead_stock", count: summary.deadStockCount, color: "#5856D6" },
  ];

  const gap = 5;
  let accumulated = 0;
  const donutArcs = rawSegments
    .filter((s) => s.count > 0)
    .map((seg) => {
      const length = Math.max(
        6,
        (seg.count / total) * RING_CIRCUMFERENCE - gap,
      );
      const offset = -accumulated;
      accumulated += (seg.count / total) * RING_CIRCUMFERENCE;
      return { ...seg, length, offset };
    });

  const totalExposure = round2(
    summary.expiryCapitalAtRisk + summary.deadStockCapitalTiedUp,
  );
  const exposurePercent =
    summary.totalRetailValue > 0
      ? round2((totalExposure / summary.totalRetailValue) * 100)
      : 0;

  const maxBarBase = Math.max(summary.totalRetailValue, totalExposure, 1);
  const expiryBarPct = Math.min(
    100,
    Math.max(
      summary.expiryCapitalAtRisk > 0 ? 12 : 0,
      Math.round(
        (summary.expiryCapitalAtRisk / Math.max(totalExposure, 1)) * 100,
      ),
    ),
  );
  const slowBarPct = Math.min(
    100,
    Math.max(
      summary.deadStockCapitalTiedUp > 0 ? 12 : 0,
      Math.round(
        (summary.deadStockCapitalTiedUp / Math.max(totalExposure, 1)) * 100,
      ),
    ),
  );
  const healthyRetailEstimate = Math.max(
    0,
    round2(summary.totalRetailValue - totalExposure),
  );
  const safeBarPct = Math.min(
    100,
    Math.max(12, Math.round((healthyRetailEstimate / maxBarBase) * 100)),
  );

  const spotlightItem =
    items.find((i) => i.status === "expiring_soon") ??
    items.find((i) => i.status === "dead_stock") ??
    items[0] ??
    null;

  const spotlightDiscount =
    spotlightItem && spotlightItem.suggestedDiscountPercent > 0
      ? spotlightItem.suggestedDiscountPercent
      : 20;
  const spotlightOfferPrice = spotlightItem
    ? round2(spotlightItem.sellingPrice * (1 - spotlightDiscount / 100))
    : 0;
  const spotlightRecoverable = spotlightItem
    ? round2(spotlightItem.quantity * spotlightOfferPrice)
    : 0;

  const reorderCount = summary.reorderLineCount;

  function handleExportReorder() {
    if (items.length === 0) return;
    const csv = buildReorderCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopsense-reorder-list-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Reorder list downloaded (${reorderCount} items).`);
  }

  async function handleCopyReorderWhatsApp() {
    if (!shop || items.length === 0) return;
    const text = buildReorderWhatsAppText(shop, items);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.("Supplier restock list copied for WhatsApp.");
    } catch {
      onNotify?.("Clipboard unavailable. Use Reorder CSV instead.");
    }
  }

  const quadItems: Array<{
    id: TriageStatus;
    count: number;
    label: string;
    dot: string;
  }> = [
    {
      id: "expiring_soon",
      count: summary.expiringCount,
      label: "Expiring Soon",
      dot: "bg-[#FF3B30]",
    },
    {
      id: "stockout_risk",
      count: summary.stockoutRiskCount,
      label: "Low Stock",
      dot: "bg-[#FF9500]",
    },
    {
      id: "dead_stock",
      count: summary.deadStockCount,
      label: "Slow Movers",
      dot: "bg-[#5856D6]",
    },
    {
      id: "healthy",
      count: summary.healthyCount,
      label: "Healthy",
      dot: "bg-[#34C759]",
    },
  ];

  return (
    <section
      aria-labelledby="triage-summary-heading"
      data-tour="health-cards"
      className="mb-7"
    >
      <h2 id="triage-summary-heading" className="sr-only">
        Shelf health overview and top priority action
      </h2>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* BENTO CARD 1: Apple Fitness-Style Radial Donut Gauge (4 cols) */}
        <article
          data-tour="donut-card"
          className="flex flex-col justify-between rounded-[28px] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] transition-shadow hover:shadow-[0_8px_28px_rgba(0,0,0,0.07)] lg:col-span-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold tracking-tight text-[#1D1D1F]">
                Shelf Health Score
              </h3>
              <p className="text-xs text-[#6E6E73]">
                Live status across {summary.totalSkus} items
              </p>
            </div>
            <span className="rounded-full bg-[#E8F8EE] px-2.5 py-1 text-[11px] font-bold text-[#1B7A37]">
              Live
            </span>
          </div>

          <div className="relative my-3 flex items-center justify-center py-2">
            <svg
              className="h-44 w-44 -rotate-90"
              viewBox="0 0 160 160"
              role="img"
              aria-label={`Shelf health score ${healthScore} percent: ${summary.expiringCount} expiring, ${summary.stockoutRiskCount} low stock, ${summary.deadStockCount} slow movers, ${summary.healthyCount} healthy`}
            >
              <circle
                cx="80"
                cy="80"
                r={RING_RADIUS}
                fill="none"
                stroke="#F2F2F7"
                strokeWidth="14"
              />
              {donutArcs.map((arc) => (
                <circle
                  key={arc.id}
                  cx="80"
                  cy="80"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${arc.length} ${RING_CIRCUMFERENCE}`}
                  strokeDashoffset={arc.offset}
                  className="transition-all duration-500"
                />
              ))}
            </svg>
            <div className="absolute flex flex-col items-center justify-center text-center">
              <AnimatedNumber
                value={healthScore}
                suffix="%"
                className="font-display text-4xl font-bold tracking-tight tabular-nums text-[#1D1D1F]"
              />
              <span className="mt-0.5 text-[11px] font-semibold tracking-wide text-[#6E6E73]">
                {healthLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {quadItems.map((q) => {
              const selected = activeFilter === q.id;
              const content = (
                <>
                  <span
                    aria-hidden="true"
                    className={cn("h-2.5 w-2.5 shrink-0 rounded-full", q.dot)}
                  />
                  <div className="min-w-0 text-left">
                    <p className="font-display text-sm font-bold leading-tight tabular-nums text-[#1D1D1F]">
                      {q.count} {q.count === 1 ? "Item" : "Items"}
                    </p>
                    <p className="truncate text-[11px] font-medium text-[#6E6E73]">
                      {q.label}
                    </p>
                  </div>
                </>
              );

              if (onSelectFilter) {
                return (
                  <button
                    key={q.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectFilter(selected ? "all" : q.id)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-2xl p-2.5 transition",
                      selected
                        ? "bg-[#EBF4FF] ring-2 ring-[#0071E3]"
                        : "bg-[#F5F5F7] hover:bg-[#EBEBF0]",
                    )}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={q.id}
                  className="flex items-center gap-2.5 rounded-2xl bg-[#F5F5F7] p-2.5"
                >
                  {content}
                </div>
              );
            })}
          </div>
        </article>

        {/* BENTO CARD 2: Apple Card-Style Working Capital Exposure (4 cols) */}
        <article
          data-tour="exposure-card"
          className="flex flex-col justify-between rounded-[28px] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] transition-shadow hover:shadow-[0_8px_28px_rgba(0,0,0,0.07)] lg:col-span-4"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Working Capital
                </p>
                <h3 className="font-display text-lg font-bold tracking-tight text-[#1D1D1F]">
                  Exposure Overview
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE5E5] px-2.5 py-1 text-[11px] font-bold text-[#C4121A]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {totalExposure > 0 ? "At Risk" : "Clear"}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              <AnimatedNumber
                value={totalExposure}
                prefix={currencySymbol}
                className="font-display text-3xl font-bold tracking-tight tabular-nums text-[#1D1D1F]"
              />
              <span className="text-xs font-semibold text-[#C4121A]">
                {exposurePercent}% of floor value
              </span>
            </div>

            <div className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                    <span className="h-2 w-2 rounded-full bg-[#FF3B30]" />
                    Expiry Risk
                  </span>
                  <span className="font-bold tabular-nums text-[#1D1D1F]">
                    {formatMoney(summary.expiryCapitalAtRisk, currencySymbol)}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                  <div
                    style={{ width: `${expiryBarPct}%` }}
                    className="h-full rounded-full bg-[#FF3B30] transition-all duration-500"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="rounded-full bg-[#FFE5E5] px-2 py-0.5 font-semibold text-[#C4121A]">
                    Clear with flash deal
                  </span>
                  <span className="font-medium text-[#6E6E73]">
                    {summary.expiringCount} perishable SKU
                    {summary.expiringCount === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                    <span className="h-2 w-2 rounded-full bg-[#5856D6]" />
                    Slow / Idle Stock
                  </span>
                  <span className="font-bold tabular-nums text-[#1D1D1F]">
                    {formatMoney(summary.deadStockCapitalTiedUp, currencySymbol)}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                  <div
                    style={{ width: `${slowBarPct}%` }}
                    className="h-full rounded-full bg-[#5856D6] transition-all duration-500"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="rounded-full bg-[#EEF0FF] px-2 py-0.5 font-semibold text-[#4338CA]">
                    Bundle with bestsellers
                  </span>
                  <span className="font-medium text-[#6E6E73]">
                    {summary.deadStockCount} slow SKU
                    {summary.deadStockCount === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                    <span className="h-2 w-2 rounded-full bg-[#34C759]" />
                    Active Floor Value
                  </span>
                  <span className="font-bold tabular-nums text-[#1B7A37]">
                    {formatMoney(healthyRetailEstimate, currencySymbol)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                  <div
                    style={{ width: `${safeBarPct}%` }}
                    className="h-full rounded-full bg-[#34C759] transition-all duration-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#F2F2F7] pt-4">
            <button
              type="button"
              disabled={reorderCount === 0 || items.length === 0}
              onClick={handleExportReorder}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F2F2F7] px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#E5E5EA] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Reorder CSV ({reorderCount})
            </button>
            {shop && (
              <button
                type="button"
                disabled={reorderCount === 0 || items.length === 0}
                onClick={handleCopyReorderWhatsApp}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3A3A3C] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                WhatsApp
              </button>
            )}
          </div>
        </article>

        {/* BENTO CARD 3: Apple Space-Black Titanium Spotlight Card (4 cols) */}
        <article
          data-tour="spotlight-card"
          className="relative flex flex-col justify-between overflow-hidden rounded-[28px] bg-[#1D1D1F] p-6 text-white shadow-[0_12px_36px_rgba(0,0,0,0.16)] lg:col-span-4"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#0071E3]/25 blur-3xl"
          />

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#F5F5F7]">
                <Sparkles
                  className="h-3.5 w-3.5 text-[#2997FF]"
                  aria-hidden="true"
                />
                Top Priority Promo
              </span>
              {spotlightItem?.daysToExpiry !== null &&
                spotlightItem?.daysToExpiry !== undefined && (
                  <span className="rounded-full bg-[#FF453A]/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#FF6961] ring-1 ring-[#FF453A]/40">
                    {spotlightItem.daysToExpiry <= 0
                      ? "DUE TODAY"
                      : `${spotlightItem.daysToExpiry} DAYS LEFT`}
                  </span>
                )}
            </div>

            {spotlightItem ? (
              <>
                <div className="mt-5 flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-white">
                    <Package className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-xl font-bold leading-snug text-white">
                      {spotlightItem.name}
                    </h3>
                    <p className="truncate text-xs font-medium text-[#A1A1A6]">
                      {spotlightItem.category} &bull; {spotlightItem.quantity}{" "}
                      {spotlightItem.unit} on shelf
                    </p>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl bg-white/[0.08] p-4 ring-1 ring-white/10 backdrop-blur-md">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-medium text-[#A1A1A6] line-through">
                        {formatMoney(spotlightItem.sellingPrice, currencySymbol)}
                      </span>
                      <span className="font-display text-3xl font-bold tabular-nums text-white">
                        {formatMoney(spotlightOfferPrice, currencySymbol)}
                      </span>
                    </div>
                    <span className="rounded-full bg-[#30D158]/20 px-2.5 py-1 text-xs font-bold text-[#30D158] ring-1 ring-[#30D158]/35">
                      -{spotlightDiscount}% Off
                    </span>
                  </div>

                  <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#D1D1D6]">
                    <TrendingUp
                      className="h-4 w-4 shrink-0 text-[#30D158]"
                      aria-hidden="true"
                    />
                    <span>
                      {formatMoney(spotlightRecoverable, currencySymbol)}{" "}
                      recoverable cash vs waste
                    </span>
                  </p>
                </div>
              </>
            ) : (
              <div className="mt-8 rounded-2xl bg-white/10 p-4 text-sm text-[#D1D1D6]">
                Add products to unlock instant flash-deal spotlights.
              </div>
            )}
          </div>

          <div className="relative z-10 mt-6 space-y-2">
            <button
              type="button"
              disabled={!spotlightItem || !onLaunchSpotlightPromo}
              onClick={() =>
                spotlightItem && onLaunchSpotlightPromo?.(spotlightItem)
              }
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0077ED] active:scale-[0.99] disabled:opacity-50"
            >
              <span>Launch Flash Promo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="text-center text-[11px] font-medium text-[#A1A1A6]">
              Generates WhatsApp broadcast + printable shelf poster
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
