"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Megaphone,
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
    badgeClass: string;
    stripeClass: string;
    icon: typeof Clock;
  }
> = {
  expiring_soon: {
    label: "Expiring Soon",
    badgeClass: "border-red-200 bg-red-50 text-red-900",
    stripeClass: "bg-red-600",
    icon: Clock,
  },
  stockout_risk: {
    label: "Stockout Risk",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-900",
    stripeClass: "bg-amber-500",
    icon: AlertTriangle,
  },
  dead_stock: {
    label: "Slow / Excess",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-900",
    stripeClass: "bg-violet-600",
    icon: Archive,
  },
  healthy: {
    label: "Healthy",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-900",
    stripeClass: "bg-emerald-600",
    icon: CheckCircle2,
  },
};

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
      onNotify("Clipboard unavailable. Use Export Reorder CSV instead.");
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
      {/* Header + Restock Actions */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="triage-queue-heading"
            className="text-lg font-extrabold tracking-tight text-slate-950"
          >
            Today&apos;s Priority Action List
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            Highest-urgency shelves first — clear near-expiry items with promos or
            export fast-mover restocks in one tap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reorderCount === 0}
            onClick={handleDownloadReorderCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Reorder CSV ({reorderCount})
          </button>
          <button
            type="button"
            disabled={reorderCount === 0}
            onClick={handleCopyReorderWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            WhatsApp Restock List
          </button>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-slate-950 text-white shadow-sm"
                    : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <label htmlFor="triage-search" className="sr-only">
            Search inventory by product name, SKU, category, or supplier
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            id="triage-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search item, SKU, supplier..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 shadow-xs placeholder:text-slate-500"
          />
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-sm font-extrabold text-slate-900">
            No items match this filter.
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Clear your search or add new inventory from the Add Stock tab.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile-First Action Cards (< lg) */}
          <div className="grid grid-cols-1 gap-3 lg:hidden">
            {filteredItems.map((item) => {
              const meta = STATUS_META[item.status];
              const StatusIcon = meta.icon;
              const isBusy = busyId === item.id;
              const canPromote =
                item.status === "expiring_soon" ||
                item.status === "dead_stock" ||
                item.status === "healthy";
              const isTourTarget = item.id === firstPromotableId;

              return (
                <article
                  key={item.id}
                  className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 left-0 top-0 w-1.5 ${meta.stripeClass}`}
                  />

                  <div className="pl-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${meta.badgeClass}`}
                        >
                          <StatusIcon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                        <h3 className="mt-1.5 text-base font-extrabold text-slate-950">
                          {item.name}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">
                          {item.category} &bull; MRP{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}
                          {item.daysToExpiry !== null
                            ? ` • ${item.daysToExpiry <= 0 ? "Due today" : `${item.daysToExpiry}d expiry`}`
                            : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                      {item.reason}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {/* Inline qty stepper */}
                      <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => handleStepQuantity(item, -1)}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="rounded-lg bg-white p-1.5 text-slate-800 shadow-xs disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[4.5rem] text-center text-xs font-extrabold tabular-nums text-slate-950">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStepQuantity(item, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="rounded-lg bg-white p-1.5 text-slate-800 shadow-xs disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {canPromote && (
                        <button
                          type="button"
                          data-tour={isTourTarget ? "first-promo-mobile" : undefined}
                          onClick={() => onPromoteItem(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800"
                        >
                          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                          Create Promo
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Crisp Desktop Table (lg+) */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">
                Daily shop inventory triage queue with stock levels, expiry risk,
                and recommended actions
              </caption>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th scope="col" className="px-5 py-3.5">
                    Product
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Status &amp; Impact
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Stock On Hand
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Expiry &amp; Margin
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Suggested Next Step
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const meta = STATUS_META[item.status];
                  const StatusIcon = meta.icon;
                  const isBusy = busyId === item.id;
                  const canPromote =
                    item.status === "expiring_soon" ||
                    item.status === "dead_stock" ||
                    item.status === "healthy";
                  const isTourTarget = item.id === firstPromotableId;

                  return (
                    <tr
                      key={item.id}
                      className="align-middle transition hover:bg-emerald-50/30"
                    >
                      <td className="px-5 py-4">
                        <p className="font-extrabold text-slate-950">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-slate-600">
                          <span className="font-mono font-semibold text-slate-700">
                            {item.sku}
                          </span>{" "}
                          &bull; {item.category}
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${meta.badgeClass}`}
                        >
                          <StatusIcon
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {meta.label}
                        </span>
                        {item.capitalAtRisk > 0 && (
                          <p className="mt-1.5 text-xs font-bold tabular-nums text-slate-800">
                            {formatMoney(item.capitalAtRisk, shop.currencySymbol)}{" "}
                            <span className="font-medium text-slate-600">
                              {item.status === "stockout_risk"
                                ? "est. profit risk"
                                : "at risk"}
                            </span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                          <button
                            type="button"
                            disabled={isBusy || item.quantity <= 0}
                            onClick={() => handleStepQuantity(item, -1)}
                            aria-label={`Decrease quantity for ${item.name}`}
                            className="rounded-lg bg-white p-1 text-slate-700 shadow-xs hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[4.25rem] text-center text-xs font-extrabold tabular-nums text-slate-950">
                            {item.quantity} {item.unit}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStepQuantity(item, 1)}
                            aria-label={`Increase quantity for ${item.name}`}
                            className="rounded-lg bg-white p-1 text-slate-700 shadow-xs hover:bg-slate-100 disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-600">
                          {item.avgDailySales}/day &bull;{" "}
                          {item.daysOfSupply !== null
                            ? `${item.daysOfSupply}d cover`
                            : "Stagnant"}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-xs">
                        <p className="font-bold text-slate-900">
                          {formatShortDate(item.expiryDate)}
                        </p>
                        {item.daysToExpiry !== null && (
                          <p
                            className={`mt-0.5 font-bold ${
                              item.daysToExpiry <= 3
                                ? "text-red-800"
                                : "text-slate-600"
                            }`}
                          >
                            {item.daysToExpiry <= 0
                              ? "Due today"
                              : `${item.daysToExpiry} day${item.daysToExpiry === 1 ? "" : "s"} left`}
                          </p>
                        )}
                        <p className="mt-1 font-medium text-slate-700">
                          MRP{" "}
                          {formatMoney(item.sellingPrice, shop.currencySymbol)}{" "}
                          &bull; {item.grossMarginPercent}% margin
                        </p>
                      </td>

                      <td className="max-w-xs px-4 py-4">
                        <p className="text-xs leading-relaxed font-medium text-slate-800">
                          {item.reason}
                        </p>
                        {item.recommendedReorderQty > 0 && (
                          <span className="mt-1.5 inline-block rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-950">
                            Reorder +{item.recommendedReorderQty} {item.unit}
                          </span>
                        )}
                        {item.suggestedDiscountPercent > 0 && (
                          <span className="mt-1.5 inline-block rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-950">
                            Ideal flash offer: {item.suggestedDiscountPercent}% OFF
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {canPromote && (
                            <button
                              type="button"
                              data-tour={
                                isTourTarget ? "first-promo-btn" : undefined
                              }
                              onClick={() => onPromoteItem(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
                            >
                              <Megaphone
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Create Promo
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item)}
                            aria-label={`Delete ${item.name}`}
                            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-red-300 hover:bg-red-50 hover:text-red-800 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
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
    </section>
  );
}
