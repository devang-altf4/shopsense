"use client";

import { motion } from "motion/react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
} from "lucide-react";
import type { TriageStatus, TriageSummary } from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { AnimatedNumber } from "./ui/AnimatedNumber";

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
  const total = Math.max(summary.totalSkus, 1);

  const cards: Array<{
    id: TriageStatus;
    label: string;
    count: number;
    metricText: string;
    sharePercent: number;
    icon: typeof Clock;
    dotColor: string;
    barColor: string;
    activeBorder: string;
    iconColor: string;
  }> = [
    {
      id: "expiring_soon",
      label: "Expiring Soon",
      count: summary.expiringCount,
      metricText: `${formatMoney(summary.expiryCapitalAtRisk, currencySymbol)} at risk`,
      sharePercent: Math.round((summary.expiringCount / total) * 100),
      icon: Clock,
      dotColor: "bg-red-600",
      barColor: "bg-red-600",
      activeBorder: "border-red-600 ring-1 ring-red-600/20 bg-red-50/30",
      iconColor: "text-red-700",
    },
    {
      id: "stockout_risk",
      label: "Stockout Risk",
      count: summary.stockoutRiskCount,
      metricText: `${summary.reorderLineCount} reorder line${summary.reorderLineCount === 1 ? "" : "s"}`,
      sharePercent: Math.round((summary.stockoutRiskCount / total) * 100),
      icon: AlertTriangle,
      dotColor: "bg-amber-600",
      barColor: "bg-amber-500",
      activeBorder: "border-amber-600 ring-1 ring-amber-600/20 bg-amber-50/30",
      iconColor: "text-amber-700",
    },
    {
      id: "dead_stock",
      label: "Slow / Excess",
      count: summary.deadStockCount,
      metricText: `${formatMoney(summary.deadStockCapitalTiedUp, currencySymbol)} locked`,
      sharePercent: Math.round((summary.deadStockCount / total) * 100),
      icon: Archive,
      dotColor: "bg-violet-600",
      barColor: "bg-violet-600",
      activeBorder: "border-violet-600 ring-1 ring-violet-600/20 bg-violet-50/30",
      iconColor: "text-violet-700",
    },
    {
      id: "healthy",
      label: "Healthy Stock",
      count: summary.healthyCount,
      metricText: `${formatMoney(summary.totalRetailValue, currencySymbol)} retail`,
      sharePercent: Math.round((summary.healthyCount / total) * 100),
      icon: CheckCircle2,
      dotColor: "bg-emerald-600",
      barColor: "bg-emerald-600",
      activeBorder:
        "border-emerald-700 ring-1 ring-emerald-700/20 bg-emerald-50/30",
      iconColor: "text-emerald-700",
    },
  ];

  return (
    <section
      aria-labelledby="triage-summary-heading"
      data-tour="health-cards"
      className="mb-6 space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="triage-summary-heading"
          className="text-xs font-semibold uppercase tracking-wider text-zinc-600"
        >
          Inventory Health Overview
        </h2>
        <p className="font-mono text-xs text-zinc-600">
          <span className="font-semibold text-zinc-900">
            {summary.totalSkus}
          </span>{" "}
          SKUs &middot;{" "}
          <span className="font-semibold text-zinc-900">
            {summary.totalUnits.toLocaleString("en-IN")}
          </span>{" "}
          units tracked
        </p>
      </div>

      {/* Tremor-style Clean Hairline KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeFilter === card.id;
          const interactive = Boolean(onSelectFilter);

          const inner = (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                  <span
                    aria-hidden="true"
                    className={cn("h-2 w-2 rounded-full", card.dotColor)}
                  />
                  {card.label}
                </span>
                <Icon
                  className={cn("h-4 w-4 shrink-0", card.iconColor)}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <AnimatedNumber
                  value={card.count}
                  className="text-3xl font-semibold tracking-tight tabular-nums text-zinc-950"
                />
                <span className="font-mono text-xs font-medium text-zinc-600">
                  {card.sharePercent}%
                </span>
              </div>

              <p className="mt-2 truncate font-mono text-xs font-medium text-zinc-700">
                {card.metricText}
              </p>
            </>
          );

          if (interactive && onSelectFilter) {
            return (
              <motion.button
                key={card.id}
                type="button"
                whileHover={{ y: -2 }}
                transition={{ type: "spring", stiffness: 450, damping: 30 }}
                aria-pressed={isSelected}
                onClick={() => onSelectFilter(isSelected ? "all" : card.id)}
                className={cn(
                  "rounded-xl border border-zinc-200/90 bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300",
                  isSelected && card.activeBorder,
                )}
              >
                {inner}
              </motion.button>
            );
          }

          return (
            <article
              key={card.id}
              className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              {inner}
            </article>
          );
        })}
      </div>

      {/* Tremor CategoryBar: Proportional Shelf Risk Distribution */}
      <div className="rounded-xl border border-zinc-200/90 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-zinc-800">
            Shelf Composition
          </span>
          <span className="text-zinc-600">
            {onSelectFilter
              ? "Click any card above to focus a risk bucket"
              : "Live distribution across active SKUs"}
          </span>
        </div>

        <div
          className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100"
          role="img"
          aria-label={`Shelf composition: ${summary.expiringCount} expiring soon, ${summary.stockoutRiskCount} stockout risk, ${summary.deadStockCount} slow or excess, ${summary.healthyCount} healthy`}
        >
          {cards.map((segment) =>
            segment.count > 0 ? (
              <motion.div
                key={segment.id}
                initial={{ width: 0 }}
                animate={{ width: `${(segment.count / total) * 100}%` }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                className={cn(
                  "h-full first:rounded-l-full last:rounded-r-full",
                  segment.barColor,
                )}
              />
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}
