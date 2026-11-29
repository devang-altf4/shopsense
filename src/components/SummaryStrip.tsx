"use client";

import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Package,
} from "lucide-react";
import type { TriageSummary } from "@/domain/types";
import { formatMoney } from "@/lib/format";

interface SummaryStripProps {
  summary: TriageSummary;
  currencySymbol: string;
}

export function SummaryStrip({ summary, currencySymbol }: SummaryStripProps) {
  const cards = [
    {
      id: "expiring",
      label: "Expiring Soon",
      value: String(summary.expiringCount),
      subtext: `${formatMoney(summary.expiryCapitalAtRisk, currencySymbol)} cost at risk`,
      icon: Clock,
      accent: "border-red-300 bg-red-50/70 text-red-900",
      iconWrap: "bg-red-100 text-red-800",
    },
    {
      id: "stockout",
      label: "Stockout Risk",
      value: String(summary.stockoutRiskCount),
      subtext: `${summary.reorderLineCount} fast-mover${summary.reorderLineCount === 1 ? "" : "s"} to reorder`,
      icon: AlertTriangle,
      accent: "border-amber-300 bg-amber-50/70 text-amber-900",
      iconWrap: "bg-amber-100 text-amber-800",
    },
    {
      id: "dead",
      label: "Dead / Excess Stock",
      value: String(summary.deadStockCount),
      subtext: `${formatMoney(summary.deadStockCapitalTiedUp, currencySymbol)} working capital locked`,
      icon: Archive,
      accent: "border-violet-300 bg-violet-50/70 text-violet-900",
      iconWrap: "bg-violet-100 text-violet-800",
    },
    {
      id: "healthy",
      label: "Healthy SKUs",
      value: String(summary.healthyCount),
      subtext: `${summary.totalSkus} total SKUs • ${formatMoney(summary.totalRetailValue, currencySymbol)} retail`,
      icon: CheckCircle2,
      accent: "border-emerald-300 bg-emerald-50/70 text-emerald-900",
      iconWrap: "bg-emerald-100 text-emerald-800",
    },
  ];

  return (
    <section aria-labelledby="triage-summary-heading" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="triage-summary-heading"
          className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-700"
        >
          <Package className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Live Stock Health Snapshot
        </h2>
        <span className="text-xs font-medium text-slate-600">
          {summary.totalUnits.toLocaleString("en-IN")} units tracked on shelves
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.id}
              className={`rounded-xl border p-4 shadow-xs ${card.accent}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">
                    {card.label}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
                    {card.value}
                  </p>
                </div>
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${card.iconWrap}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-700">
                {card.subtext}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
