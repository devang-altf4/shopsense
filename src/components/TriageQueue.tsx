"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coffee,
  Croissant,
  Milk,
  Minus,
  Package,
  Pill,
  Plus,
  Printer,
  Search,
  Send,
  ShoppingBasket,
  Trash2,
} from "lucide-react";
import { round2 } from "@/domain/triage";
import type {
  PromoCampaign,
  ShopProfile,
  TriageStatus,
  TriagedInventoryItem,
} from "@/domain/types";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";

interface TriageQueueProps {
  shop: ShopProfile;
  items: TriagedInventoryItem[];
  statusFilter: TriageStatus | "all";
  onStatusFilterChange: (next: TriageStatus | "all") => void;
  onPromoteItem: (item: TriagedInventoryItem) => void;
  onUpdateQuantity: (itemId: string, nextQuantity: number) => Promise<void>;
  onDeleteItem: (itemId: string, itemName: string) => Promise<void>;
  onNotify: (message: string) => void;
  latestCampaign?: PromoCampaign | null;
  onOpenPromoStudio?: () => void;
}

type SortKey = "urgency" | "risk" | "stock";

function getCategoryVisual(category: string): {
  icon: typeof Package;
  tint: string;
} {
  const c = category.toLowerCase();
  if (c.includes("dairy") || c.includes("milk") || c.includes("chilled")) {
    return { icon: Milk, tint: "bg-[#EBF4FF] text-[#0071E3]" };
  }
  if (
    c.includes("bread") ||
    c.includes("bak") ||
    c.includes("cake") ||
    c.includes("vien")
  ) {
    return { icon: Croissant, tint: "bg-[#FFF3E0] text-[#B25000]" };
  }
  if (c.includes("bev") || c.includes("juice") || c.includes("coffee")) {
    return { icon: Coffee, tint: "bg-[#E8F8EE] text-[#1B7A37]" };
  }
  if (
    c.includes("otc") ||
    c.includes("pharma") ||
    c.includes("supp") ||
    c.includes("hydra") ||
    c.includes("derma") ||
    c.includes("hygiene")
  ) {
    return { icon: Pill, tint: "bg-[#EEF0FF] text-[#4338CA]" };
  }
  if (
    c.includes("staple") ||
    c.includes("gourmet") ||
    c.includes("health") ||
    c.includes("dry")
  ) {
    return { icon: ShoppingBasket, tint: "bg-[#F2F2F7] text-[#1D1D1F]" };
  }
  return { icon: Package, tint: "bg-[#F2F2F7] text-[#1D1D1F]" };
}

function getCardMetrics(item: TriagedInventoryItem, currencySymbol: string) {
  const discount =
    item.suggestedDiscountPercent > 0 ? item.suggestedDiscountPercent : 0;
  const offerPrice =
    discount > 0
      ? round2(item.sellingPrice * (1 - discount / 100))
      : item.sellingPrice;

  if (item.status === "expiring_soon") {
    const pct =
      item.daysToExpiry !== null
        ? Math.max(25, Math.min(98, 100 - item.daysToExpiry * 8))
        : 85;
    return {
      pillText:
        item.daysToExpiry !== null
          ? item.daysToExpiry <= 0
            ? "Due Today"
            : `${item.daysToExpiry}d to Expiry`
          : "Expiring Soon",
      pillClass: "bg-[#FFE5E5] text-[#C4121A]",
      pillIcon: Clock,
      rightLabel: "Suggested Offer",
      rightValue: formatMoney(offerPrice, currencySymbol),
      rightSub: discount > 0 ? `(-${discount}%)` : "",
      rightValueClass: "text-[#0071E3]",
      barLabel: "Clearance urgency",
      barStat: `${pct}% Critical`,
      barStatClass: "text-[#C4121A]",
      barFill: pct,
      barClass: "bg-[#FF3B30]",
      ctaLabel: "Promo Studio",
      ctaPrimary: true,
    };
  }

  if (item.status === "stockout_risk") {
    const cover = item.daysOfSupply ?? 0;
    const pct = Math.max(12, Math.min(95, Math.round((cover / 7) * 100)));
    return {
      pillText: cover <= 0 ? "Out of Stock" : `Low: ${cover}d left`,
      pillClass: "bg-[#FFF3E0] text-[#B25000]",
      pillIcon: AlertTriangle,
      rightLabel: "Daily Velocity",
      rightValue: `${item.avgDailySales}`,
      rightSub: `${item.unit}/day`,
      rightValueClass: "text-[#1D1D1F]",
      barLabel: "Stock cover left",
      barStat: `${pct}% in bin`,
      barStatClass: "text-[#B25000]",
      barFill: pct,
      barClass: "bg-[#FF9500]",
      ctaLabel: `Reorder +${item.recommendedReorderQty}`,
      ctaPrimary: false,
    };
  }

  if (item.status === "dead_stock") {
    const pct =
      item.daysOfSupply === null
        ? 92
        : Math.max(30, Math.min(95, Math.round((item.daysOfSupply / 120) * 100)));
    return {
      pillText:
        item.avgDailySales === 0
          ? "0 Sales/day"
          : `Slow: ${item.avgDailySales}/d`,
      pillClass: "bg-[#EEF0FF] text-[#4338CA]",
      pillIcon: Archive,
      rightLabel: "Tied Capital",
      rightValue: formatMoney(item.capitalAtRisk, currencySymbol),
      rightSub: "",
      rightValueClass: "text-[#4338CA]",
      barLabel: "Shelf stagnation",
      barStat: item.daysOfSupply ? `${item.daysOfSupply}d cover` : "Idle stock",
      barStatClass: "text-[#4338CA]",
      barFill: pct,
      barClass: "bg-[#5856D6]",
      ctaLabel: discount > 0 ? `Bundle (-${discount}%)` : "Bundle Deal",
      ctaPrimary: true,
    };
  }

  return {
    pillText: "Healthy",
    pillClass: "bg-[#E8F8EE] text-[#1B7A37]",
    pillIcon: CheckCircle2,
    rightLabel: "Gross Margin",
    rightValue: `${item.grossMarginPercent}%`,
    rightSub: `${item.avgDailySales}/day`,
    rightValueClass: "text-[#1B7A37]",
    barLabel: "Turn health",
    barStat: item.daysOfSupply ? `${item.daysOfSupply}d supply` : "Balanced",
    barStatClass: "text-[#1B7A37]",
    barFill: 76,
    barClass: "bg-[#34C759]",
    ctaLabel: "Feature Deal",
    ctaPrimary: false,
  };
}

export function TriageQueue({
  shop,
  items,
  statusFilter,
  onStatusFilterChange,
  onPromoteItem,
  onUpdateQuantity,
  onDeleteItem,
  onNotify,
  latestCampaign,
  onOpenPromoStudio,
}: TriageQueueProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("urgency");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.supplierName.toLowerCase().includes(query)
      );
    });

    if (sortBy === "risk") {
      return [...list].sort((a, b) => b.capitalAtRisk - a.capitalAtRisk);
    }
    if (sortBy === "stock") {
      return [...list].sort((a, b) => b.quantity - a.quantity);
    }
    return list;
  }, [items, searchQuery, statusFilter, sortBy]);

  const firstPromotableId = useMemo(
    () =>
      filteredItems.find(
        (i) =>
          i.status === "expiring_soon" ||
          i.status === "dead_stock" ||
          i.status === "healthy",
      )?.id ?? null,
    [filteredItems],
  );

  async function handleStepQuantity(item: TriagedInventoryItem, delta: number) {
    const nextQty = Math.max(0, item.quantity + delta);
    if (nextQty === item.quantity) return;
    setBusyId(item.id);
    try {
      await onUpdateQuantity(item.id, nextQty);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: TriagedInventoryItem) {
    setBusyId(item.id);
    try {
      await onDeleteItem(item.id, item.name);
    } finally {
      setBusyId(null);
    }
  }

  const filterChips: Array<{
    key: TriageStatus | "all";
    label: string;
    dot?: string;
  }> = [
    { key: "all", label: `All (${items.length})` },
    {
      key: "expiring_soon",
      label: `Expiring (${items.filter((i) => i.status === "expiring_soon").length})`,
      dot: "bg-[#FF3B30]",
    },
    {
      key: "stockout_risk",
      label: `Low Stock (${items.filter((i) => i.status === "stockout_risk").length})`,
      dot: "bg-[#FF9500]",
    },
    {
      key: "dead_stock",
      label: `Slow (${items.filter((i) => i.status === "dead_stock").length})`,
      dot: "bg-[#5856D6]",
    },
    {
      key: "healthy",
      label: `Healthy (${items.filter((i) => i.status === "healthy").length})`,
      dot: "bg-[#34C759]",
    },
  ];

  const teaserItem =
    items.find((i) => i.status === "expiring_soon") ??
    items.find((i) => i.status === "dead_stock") ??
    items[0] ??
    null;

  const teaserDiscount =
    latestCampaign?.discountPercent ??
    (teaserItem?.suggestedDiscountPercent || 20);
  const teaserOfferPrice = latestCampaign
    ? latestCampaign.offerCombinedPrice
    : teaserItem
      ? round2(teaserItem.sellingPrice * (1 - teaserDiscount / 100))
      : 0;
  const teaserMrp = latestCampaign
    ? latestCampaign.originalCombinedPrice
    : teaserItem?.sellingPrice ?? 0;

  return (
    <section aria-labelledby="triage-queue-heading" className="space-y-6">
      {/* Apple Segmented Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-[24px] bg-white p-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] xl:flex-row xl:items-center xl:justify-between">
        <div
          className="flex flex-wrap items-center gap-1 rounded-2xl bg-[#F2F2F7] p-1 sm:rounded-full"
          role="group"
          aria-label="Filter stock by triage bucket"
        >
          {filterChips.map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={active}
                onClick={() => onStatusFilterChange(chip.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                  active
                    ? "bg-white text-[#1D1D1F] shadow-xs"
                    : "text-[#6E6E73] hover:text-[#1D1D1F]",
                )}
              >
                {chip.dot && (
                  <span
                    aria-hidden="true"
                    className={cn("h-1.5 w-1.5 rounded-full", chip.dot)}
                  />
                )}
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <label htmlFor="triage-search" className="sr-only">
              Search inventory by product name, SKU, category, or supplier
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
              aria-hidden="true"
            />
            <input
              id="triage-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item or category..."
              className="h-10 w-full rounded-full bg-[#F2F2F7] pl-10 pr-4 text-xs font-medium text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30"
            />
          </div>

          <label htmlFor="triage-sort" className="sr-only">
            Sort inventory cards
          </label>
          <select
            id="triage-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-10 rounded-full bg-[#F2F2F7] px-4 text-xs font-semibold text-[#1D1D1F]"
          >
            <option value="urgency">Sort: Urgency</option>
            <option value="risk">Sort: Value at Risk</option>
            <option value="stock">Sort: Stock Count</option>
          </select>
        </div>
      </div>

      {/* Section Heading */}
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h2
            id="triage-queue-heading"
            className="font-display text-xl font-bold tracking-tight text-[#1D1D1F]"
          >
            Active Floor Ledger
          </h2>
          <p className="text-xs text-[#6E6E73]">
            Tap any product to launch a flash promo or update live shelf counts
          </p>
        </div>
        <span className="hidden rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#6E6E73] ring-1 ring-black/[0.06] sm:inline-block">
          {filteredItems.length} of {items.length} items
        </span>
      </div>

      {/* 3-Column Visual Product Cards */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[28px] bg-white p-12 text-center shadow-sm ring-1 ring-black/[0.05]">
          <p className="font-display text-base font-bold text-[#1D1D1F]">
            No items match this filter.
          </p>
          <p className="mt-1 text-xs text-[#6E6E73]">
            Clear your search or add stock in the Add Stock tab.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item, idx) => {
            const cat = getCategoryVisual(item.category);
            const CatIcon = cat.icon;
            const metrics = getCardMetrics(item, shop.currencySymbol);
            const PillIcon = metrics.pillIcon;
            const isBusy = busyId === item.id;
            const isTourTarget = item.id === firstPromotableId;
            const isStockout = item.status === "stockout_risk";

            return (
              <article
                key={item.id}
                data-tour={idx === 0 ? "first-product-card" : undefined}
                className="group flex flex-col justify-between rounded-[28px] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                          cat.tint,
                        )}
                      >
                        <CatIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                        {item.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap",
                          metrics.pillClass,
                        )}
                      >
                        <PillIcon className="h-3 w-3" aria-hidden="true" />
                        {metrics.pillText}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded-full p-1 text-[#8E8E93] transition hover:bg-[#FFE5E5] hover:text-[#C4121A] disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4">
                    <h3 className="font-display text-lg font-bold leading-snug text-[#1D1D1F] transition-colors group-hover:text-[#0071E3]">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                      {item.sku}
                      {item.supplierName ? ` • ${item.supplierName}` : ""}
                    </p>
                  </div>

                  {/* Clean Apple-Gray Inset Pricing Box */}
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#F5F5F7] px-4 py-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Store MRP
                      </p>
                      <p className="font-display text-lg font-bold tabular-nums text-[#1D1D1F]">
                        {formatMoney(item.sellingPrice, shop.currencySymbol)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                        {metrics.rightLabel}
                      </p>
                      <p
                        className={cn(
                          "font-display text-lg font-bold tabular-nums",
                          metrics.rightValueClass,
                        )}
                      >
                        {metrics.rightValue}{" "}
                        {metrics.rightSub && (
                          <span className="text-xs font-semibold">
                            {metrics.rightSub}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#6E6E73]">
                        {metrics.barLabel}
                      </span>
                      <span
                        className={cn(
                          "font-bold tabular-nums",
                          metrics.barStatClass,
                        )}
                      >
                        {metrics.barStat}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2F2F7]">
                      <div
                        style={{ width: `${metrics.barFill}%` }}
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          metrics.barClass,
                        )}
                      />
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#F2F2F7] pt-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F2F7] px-2 py-1">
                    <button
                      type="button"
                      disabled={isBusy || item.quantity <= 0}
                      onClick={() => handleStepQuantity(item, -1)}
                      aria-label={`Decrease quantity for ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition hover:bg-white disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="min-w-[3.75rem] text-center text-xs font-bold tabular-nums text-[#1D1D1F]">
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStepQuantity(item, 1)}
                      aria-label={`Increase quantity for ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#1D1D1F] transition hover:bg-white disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {isStockout ? (
                    <button
                      type="button"
                      onClick={() =>
                        onNotify(
                          `Queued ${item.name} (+${item.recommendedReorderQty} ${item.unit}) — tap Reorder CSV or WhatsApp above to send to ${item.supplierName || "your supplier"}.`,
                        )
                      }
                      className="inline-flex h-9 items-center gap-1 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white transition hover:bg-[#3A3A3C]"
                    >
                      {metrics.ctaLabel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-tour={isTourTarget ? "first-promo-btn" : undefined}
                      onClick={() => onPromoteItem(item)}
                      className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition",
                        metrics.ctaPrimary
                          ? "bg-[#0071E3] text-white shadow-xs hover:bg-[#0077ED]"
                          : "bg-[#F2F2F7] text-[#1D1D1F] hover:bg-[#E5E5EA]",
                      )}
                    >
                      <span>{metrics.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Quick-Share Teaser Row */}
      {teaserItem && (
        <div className="grid grid-cols-1 gap-5 pt-2 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-[28px] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#E8F8EE] text-[#1B7A37]">
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                      WhatsApp Community Broadcast
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Instant local deal copy in English, Hinglish or Hindi
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#E8F8EE] px-2.5 py-1 text-[11px] font-bold text-[#1B7A37]">
                  {latestCampaign ? "Ready" : "1-Click AI"}
                </span>
              </div>

              <div className="mt-4 rounded-2xl bg-[#F5F5F7] p-4">
                <p className="text-xs font-bold text-[#1D1D1F]">
                  {shop.name} &bull; Flash Deal Preview
                </p>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#424245]">
                  {latestCampaign
                    ? latestCampaign.promo.whatsappBroadcast
                    : `Neighborhood alert: Grab ${teaserItem.name} at ${formatMoney(teaserOfferPrice, shop.currencySymbol)} (Save ${teaserDiscount}% off MRP ${formatMoney(teaserMrp, shop.currencySymbol)}) today at ${shop.name}, ${shop.locality}!`}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#6E6E73]">
                {shop.locality}
              </span>
              <button
                type="button"
                onClick={() =>
                  latestCampaign && onOpenPromoStudio
                    ? onOpenPromoStudio()
                    : onPromoteItem(teaserItem)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3A3A3C]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {latestCampaign ? "Open & Share" : "Generate Broadcast"}
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[28px] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EBF4FF] text-[#0071E3]">
                    <Printer className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                      Smart Shelf Talker Poster
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Print-ready A4 &amp; countertop markdown standee
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F2F2F7] px-2.5 py-1 text-[11px] font-semibold text-[#6E6E73]">
                  A4 / PNG
                </span>
              </div>

              <div className="mt-4 flex items-center justify-center rounded-2xl bg-[#F5F5F7] p-4">
                <div className="flex w-full max-w-sm items-center justify-between gap-4 rounded-2xl border border-dashed border-[#C7C7CC] bg-white px-5 py-4 shadow-xs">
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-[#EBF4FF] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0071E3]">
                      Today&apos;s Fresh Pick
                    </span>
                    <p className="mt-1.5 truncate font-display text-sm font-bold text-[#1D1D1F]">
                      {latestCampaign
                        ? latestCampaign.itemNames.join(" + ")
                        : teaserItem.name}
                    </p>
                    <p className="mt-1 flex items-baseline gap-2">
                      <span className="font-display text-2xl font-bold tabular-nums text-[#1D1D1F]">
                        {formatMoney(teaserOfferPrice, shop.currencySymbol)}
                      </span>
                      <span className="text-xs font-medium text-[#8E8E93] line-through">
                        {formatMoney(teaserMrp, shop.currencySymbol)}
                      </span>
                      <span className="text-xs font-bold text-[#C4121A]">
                        -{teaserDiscount}%
                      </span>
                    </p>
                  </div>
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#1D1D1F] text-center font-display text-xs font-bold leading-tight text-white">
                    SAVE
                    <br />
                    {teaserDiscount}%
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  latestCampaign && onOpenPromoStudio
                    ? onOpenPromoStudio()
                    : onPromoteItem(teaserItem)
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                {latestCampaign ? "Print / Download Poster" : "Customize Poster"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
