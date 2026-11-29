"use client";

import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import type { TriageStatus, TriageSummary } from "@/domain/types";
import { formatMoney } from "@/lib/format";

interface SummaryStripProps {
  summary: TriageSummary;
  currencySymbol: string;
  activeFilter?: TriageStatus | "all";
  onSelectFilter?: (filter: TriageStatus | "all") => void;
}

export function SummaryStrip({
  summary,
  currencySymbol,
  activeFilter = "all",
  onSelectFilter,
}: SummaryStripProps) {
  const cards: Array<{
    id: TriageStatus;
    label: string;
    value: string;
    subtext: string;
    icon: typeof Clock;
    borderClass: string;
    activeRing: string;
    iconBg: string;
    pillText: string;
  }> = [
    {
      id: "expiring_soon",
      label: "Expiring Soon",
      value: String(summary.expiringCount),
      subtext: `${formatMoney(summary.expiryCapitalAtRisk, currencySymbol)} value at risk`,
      icon: Clock,
      borderClass: "border-red-200 hover:border-red-400",
      activeRing: "ring-2 ring-red-600 border-red-500 bg-red-50/80",
      iconBg: "bg-gradient-to-br from-red-600 to-rose-700 text-white",
      pillText: "text-red-800",
    },
    {
      id: "stockout_risk",
      label: "Stockout Risk",
      value: String(summary.stockoutRiskCount),
      subtext: `${summary.reorderLineCount} fast-mover${summary.reorderLineCount === 1 ? "" : "s"} to reorder`,
      icon: AlertTriangle,
      borderClass: "border-amber-200 hover:border-amber-400",
      activeRing: "ring-2 ring-amber-600 border-amber-500 bg-amber-50/80",
      iconBg: "bg-gradient-to-br from-amber-600 to-orange-700 text-white",
      pillText: "text-amber-900",
    },
    {
      id: "dead_stock",
      label: "Slow / Excess",
      value: String(summary.deadStockCount),
      subtext: `${formatMoney(summary.deadStockCapitalTiedUp, currencySymbol)} cash tied up`,
      icon: Archive,
      borderClass: "border-violet-200 hover:border-violet-400",
      activeRing: "ring-2 ring-violet-600 border-violet-500 bg-violet-50/80",
      iconBg: "bg-gradient-to-br from-violet-600 to-purple-700 text-white",
      pillText: "text-violet-900",
    },
    {
      id: "healthy",
      label: "Healthy Shelves",
      value: String(summary.healthyCount),
      subtext: `${summary.totalSkus} items • ${formatMoney(summary.totalRetailValue, currencySymbol)}`,
      icon: CheckCircle2,
      borderClass: "border-emerald-200 hover:border-emerald-400",
      activeRing: "ring-2 ring-emerald-600 border-emerald-500 bg-emerald-50/80",
      iconBg: "bg-gradient-to-br from-emerald-600 to-teal-700 text-white",
      pillText: "text-emerald-900",
    },
  ];

  return (
    <section
      aria-labelledby="triage-summary-heading"
      data-tour="health-cards"
      className="mb-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="triage-summary-heading"
          className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-slate-700"
        >
          <TrendingUp
            className="h-4 w-4 text-emerald-700"
            aria-hidden="true"
          />
          Today&apos;s Shelf Pulse
        </h2>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200">
          {summary.totalUnits.toLocaleString("en-IN")} units on hand
          {onSelectFilter ? " • Tap a card to filter" : ""}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeFilter === card.id;
          const interactive = Boolean(onSelectFilter);

          const cardInner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`text-xs font-extrabold uppercase tracking-wide ${card.pillText}`}
                >
                  {card.label}
                </span>
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${card.iconBg}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-3xl font-black tracking-tight tabular-nums text-slate-950 sm:text-4xl">
                {card.value}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-slate-700">
                {card.subtext}
              </p>
            </>
          );

          if (interactive && onSelectFilter) {
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onSelectFilter(isSelected ? "all" : card.id)
                }
                className={`group rounded-2xl border bg-white p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected ? card.activeRing : card.borderClass
                }`}
              >
                {cardInner}
              </button>
            );
          }

          return (
            <article
              key={card.id}
              className={`rounded-2xl border bg-white p-4 shadow-sm ${card.borderClass}`}
            >
              {cardInner}
            </article>
          );
        })}
      </div>
    </section>
  );
}
