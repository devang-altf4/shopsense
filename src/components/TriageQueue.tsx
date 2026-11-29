"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  Minus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { buildReorderCsv } from "@/domain/csv";
import type {
  ShopProfile,
  TriageStatus,
  TriagedInventoryItem,
} from "@/domain/types";
import { cn } from "@/lib/cn";
import {
  buildReorderWhatsAppText,
  formatMoney,
  formatShortDate,
} from "@/lib/format";

interface TriageQueueProps {
  shop: ShopProfile;
  items: TriagedInventoryItem[];
  statusFilter: TriageStatus | "all";
  onStatusFilterChange: (next: TriageStatus | "all") => void;
  onPromoteItem: (item: TriagedInventoryItem) => void;
  onUpdateQuantity: (itemId: string, nextQuantity: number) => Promise<void>;
  onDeleteItem: (itemId: string, itemName: string) => Promise<void>;
  onNotify: (message: string) => void;
}

const STATUS_META: Record<
  TriageStatus,
  {
    label: string;
    dotClass: string;
    textClass: string;
    barClass: string;
    icon: typeof Clock;
  }
> = {
  expiring_soon: {
    label: "Expiring Soon",
    dotClass: "bg-red-600",
    textClass: "text-red-800",
    barClass: "bg-red-600",
    icon: Clock,
  },
  stockout_risk: {
    label: "Stockout Risk",
    dotClass: "bg-amber-600",
    textClass: "text-amber-800",
    barClass: "bg-amber-500",
    icon: AlertTriangle,
  },
  dead_stock: {
    label: "Slow / Excess",
    dotClass: "bg-violet-600",
    textClass: "text-violet-800",
    barClass: "bg-violet-600",
    icon: Archive,
  },
  healthy: {
    label: "Healthy",
    dotClass: "bg-emerald-600",
    textClass: "text-emerald-800",
    barClass: "bg-emerald-600",
    icon: CheckCircle2,
  },
};

function computeRunwayFillPercent(item: TriagedInventoryItem): number {
  if (item.status === "expiring_soon") {
    if (item.daysToExpiry === null) return 90;
    return Math.max(15, Math.min(100, 100 - item.daysToExpiry * 8));
  }
  if (item.status === "stockout_risk") {
    const days = item.daysOfSupply ?? 0;
    return Math.max(10, Math.min(100, Math.round((days / 7) * 100)));
  }
  if (item.status === "dead_stock") {
    return 88;
  }
  return 65;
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
}: TriageQueueProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.supplierName.toLowerCase().includes(query)
      );
    });
  }, [items, searchQuery, statusFilter]);

  const reorderCount = useMemo(
    () =>
      items.filter(
        (item) =>
          item.status === "stockout_risk" && item.recommendedReorderQty > 0,
      ).length,
    [items],
  );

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

  function handleDownloadReorderCsv() {
    const csv = buildReorderCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopsense-reorder-list-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Reorder checklist downloaded (${reorderCount} items).`);
  }

  async function handleCopyReorderWhatsApp() {
    const text = buildReorderWhatsAppText(shop, items);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify("Supplier restock message copied for WhatsApp.");
    } catch {
      onNotify("Clipboard unavailable. Use Reorder CSV instead.");
    }
  }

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

  const filterChips: Array<{ key: TriageStatus | "all"; label: string }> = [
    { key: "all", label: `All (${items.length})` },
    {
      key: "expiring_soon",
      label: `Expiring (${items.filter((i) => i.status === "expiring_soon").length})`,
    },
    {
      key: "stockout_risk",
      label: `Stockout (${items.filter((i) => i.status === "stockout_risk").length})`,
    },
    {
      key: "dead_stock",
      label: `Slow (${items.filter((i) => i.status === "dead_stock").length})`,
    },
    {
      key: "healthy",
      label: `Healthy (${items.filter((i) => i.status === "healthy").length})`,
    },
  ];

  return (
    <section aria-labelledby="triage-queue-heading" className="space-y-4">
      {/* Toolbar Container */}
      <div className="rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col gap-3 border-b border-zinc-200/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="triage-queue-heading"
              className="text-sm font-semibold text-zinc-950"
            >
              Priority Action Queue
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Sorted by expiry urgency and revenue exposure.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reorderCount === 0}
              onClick={handleDownloadReorderCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
              Reorder CSV ({reorderCount})
            </button>
            <button
              type="button"
              disabled={reorderCount === 0}
              onClick={handleCopyReorderWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp Restock
            </button>
          </div>
        </div>

        {/* Sub-toolbar: Filter Pills + Search */}
        <div className="flex flex-col gap-3 bg-zinc-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap gap-1.5"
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
                    "rounded-md px-2.5 py-1 text-xs font-medium transition",
                    active
                      ? "bg-zinc-950 text-white shadow-xs"
                      : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100 hover:text-zinc-950",
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <label htmlFor="triage-search" className="sr-only">
              Search inventory by product name, SKU, category, or supplier
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              id="triage-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter items, SKU, supplier..."
              className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8.5 pr-3 text-xs text-zinc-950 placeholder:text-zinc-500"
            />
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-zinc-900">
              No matching inventory items.
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              Try clearing your filter or adding stock in the Add Stock tab.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Clean Card Stack (< xl) */}
            <div className="divide-y divide-zinc-200/80 xl:hidden">
              {filteredItems.map((item) => {
                const meta = STATUS_META[item.status];
                const StatusIcon = meta.icon;
                const isBusy = busyId === item.id;
                const canPromote =
                  item.status === "expiring_soon" ||
                  item.status === "dead_stock" ||
                  item.status === "healthy";
                const isTourTarget = item.id === firstPromotableId;
                const fill = computeRunwayFillPercent(item);

                return (
                  <article key={item.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold",
                            meta.textClass,
                          )}
                        >
                          <StatusIcon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                        <h3 className="mt-2 text-sm font-semibold text-zinc-950">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 font-mono text-xs text-zinc-600">
                          {item.sku} &middot; MRP{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}
                          {item.daysToExpiry !== null
                            ? ` · ${item.daysToExpiry <= 0 ? "Due today" : `${item.daysToExpiry}d left`}`
                            : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Visual Runway Bar */}
                    <div
                      aria-hidden="true"
                      className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100"
                    >
                      <div
                        style={{ width: `${fill}%` }}
                        className={cn("h-full rounded-full", meta.barClass)}
                      />
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-zinc-700">
                      {item.reason}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => handleStepQuantity(item, -1)}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="rounded-md bg-white p-1.5 text-zinc-700 shadow-2xs disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[4.5rem] text-center font-mono text-xs font-semibold tabular-nums text-zinc-950">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStepQuantity(item, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="rounded-md bg-white p-1.5 text-zinc-700 shadow-2xs disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {canPromote && (
                        <button
                          type="button"
                          data-tour={
                            isTourTarget ? "first-promo-mobile" : undefined
                          }
                          onClick={() => onPromoteItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                        >
                          Create Promo
                          <ArrowUpRight
                            className="h-3.5 w-3.5 text-emerald-400"
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Editorial High-Precision Desktop Table (xl+) */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Daily shop inventory triage queue with stock levels, expiry
                  risk, and recommended actions
                </caption>
                <thead>
                  <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th scope="col" className="px-4 py-3">
                      Product
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Risk Status
                    </th>
                    <th scope="col" className="px-4 py-3">
                      On Hand &amp; Pace
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Expiry &amp; Margin
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Recommended Action
                    </th>
                    <th scope="col" className="px-4 py-3 text-right">
                      Manage
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredItems.map((item) => {
                    const meta = STATUS_META[item.status];
                    const StatusIcon = meta.icon;
                    const isBusy = busyId === item.id;
                    const canPromote =
                      item.status === "expiring_soon" ||
                      item.status === "dead_stock" ||
                      item.status === "healthy";
                    const isTourTarget = item.id === firstPromotableId;
                    const fill = computeRunwayFillPercent(item);

                    return (
                      <tr
                        key={item.id}
                        className="group align-middle transition-colors hover:bg-zinc-50/90"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-zinc-950">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-600">
                            <span className="font-mono text-zinc-700">
                              {item.sku}
                            </span>{" "}
                            &middot; {item.category}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
                              meta.textClass,
                            )}
                          >
                            <StatusIcon
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {meta.label}
                          </span>

                          {/* Subtle inline risk bar */}
                          <div
                            aria-hidden="true"
                            className="mt-2 h-1.5 w-28 overflow-hidden rounded-full bg-zinc-100"
                          >
                            <div
                              style={{ width: `${fill}%` }}
                              className={cn("h-full rounded-full", meta.barClass)}
                            />
                          </div>

                          {item.capitalAtRisk > 0 && (
                            <p className="mt-1 font-mono text-[11px] font-medium text-zinc-700">
                              {formatMoney(
                                item.capitalAtRisk,
                                shop.currencySymbol,
                              )}{" "}
                              {item.status === "stockout_risk"
                                ? "profit risk"
                                : "at risk"}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                            <button
                              type="button"
                              disabled={isBusy || item.quantity <= 0}
                              onClick={() => handleStepQuantity(item, -1)}
                              aria-label={`Decrease quantity for ${item.name}`}
                              className="rounded-md bg-white p-1 text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40"
                            >
                              <Minus
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <span className="min-w-[4.25rem] text-center font-mono text-xs font-semibold tabular-nums text-zinc-950">
                              {item.quantity} {item.unit}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStepQuantity(item, 1)}
                              aria-label={`Increase quantity for ${item.name}`}
                              className="rounded-md bg-white p-1 text-zinc-700 shadow-2xs hover:bg-zinc-100 disabled:opacity-40"
                            >
                              <Plus
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-zinc-600">
                            {item.avgDailySales}/day &middot;{" "}
                            {item.daysOfSupply !== null
                              ? `${item.daysOfSupply}d cover`
                              : "0 velocity"}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-zinc-950">
                            {formatShortDate(item.expiryDate)}
                          </p>
                          {item.daysToExpiry !== null && (
                            <p
                              className={cn(
                                "mt-0.5 font-mono text-[11px] font-semibold",
                                item.daysToExpiry <= 3
                                  ? "text-red-700"
                                  : "text-zinc-600",
                              )}
                            >
                              {item.daysToExpiry <= 0
                                ? "Due today"
                                : `${item.daysToExpiry}d remaining`}
                            </p>
                          )}
                          <p className="mt-1 font-mono text-[11px] text-zinc-600">
                            {formatMoney(
                              item.sellingPrice,
                              shop.currencySymbol,
                            )}{" "}
                            &middot; {item.grossMarginPercent}% gm
                          </p>
                        </td>

                        <td className="max-w-xs px-4 py-3.5">
                          <p className="text-xs leading-relaxed text-zinc-700">
                            {item.reason}
                          </p>
                          {item.recommendedReorderQty > 0 && (
                            <span className="mt-1.5 inline-block rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
                              Reorder +{item.recommendedReorderQty} {item.unit}
                            </span>
                          )}
                          {item.suggestedDiscountPercent > 0 && (
                            <span className="mt-1.5 inline-block rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900">
                              Suggested: {item.suggestedDiscountPercent}% off
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canPromote && (
                              <button
                                type="button"
                                data-tour={
                                  isTourTarget ? "first-promo-btn" : undefined
                                }
                                onClick={() => onPromoteItem(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                              >
                                Create Promo
                                <ArrowUpRight
                                  className="h-3.5 w-3.5 text-emerald-400"
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item)}
                              aria-label={`Delete ${item.name}`}
                              className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
