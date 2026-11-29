"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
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
    icon: typeof Clock;
  }
> = {
  expiring_soon: {
    label: "Expiring Soon",
    badgeClass: "border-red-300 bg-red-50 text-red-900",
    icon: Clock,
  },
  stockout_risk: {
    label: "Stockout Risk",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    icon: AlertTriangle,
  },
  dead_stock: {
    label: "Dead / Excess",
    badgeClass: "border-violet-300 bg-violet-50 text-violet-900",
    icon: Archive,
  },
  healthy: {
    label: "Healthy",
    badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-900",
    icon: CheckCircle2,
  },
};

export function TriageQueue({
  shop,
  items,
  onPromoteItem,
  onUpdateQuantity,
  onDeleteItem,
  onNotify,
}: TriageQueueProps) {
  const [statusFilter, setStatusFilter] = useState<TriageStatus | "all">("all");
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

  function handleDownloadReorderCsv() {
    const csv = buildReorderCsv(items);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopsense-reorder-list-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded reorder checklist (${reorderCount} SKUs).`);
  }

  async function handleCopyReorderWhatsApp() {
    const text = buildReorderWhatsAppText(shop, items);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      onNotify("Supplier restock list copied for WhatsApp.");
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
      label: `Stockout Risk (${items.filter((i) => i.status === "stockout_risk").length})`,
    },
    {
      key: "dead_stock",
      label: `Dead / Excess (${items.filter((i) => i.status === "dead_stock").length})`,
    },
    {
      key: "healthy",
      label: `Healthy (${items.filter((i) => i.status === "healthy").length})`,
    },
  ];

  return (
    <section aria-labelledby="triage-queue-heading" className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-300 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="triage-queue-heading"
            className="text-lg font-extrabold text-slate-900"
          >
            Prioritized Daily Stock Triage Queue
          </h2>
          <p className="text-xs font-medium text-slate-600">
            Ranked automatically by expiry urgency, stockout exposure, and capital at risk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={reorderCount === 0}
            onClick={handleDownloadReorderCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-amber-800" aria-hidden="true" />
            Export Reorder CSV ({reorderCount})
          </button>
          <button
            type="button"
            disabled={reorderCount === 0}
            onClick={handleCopyReorderWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Copy Supplier WhatsApp
          </button>
        </div>
      </div>

      {/* Filter bar */}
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
                onClick={() => setStatusFilter(chip.key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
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
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            id="triage-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search SKU, item, supplier..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-xs">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-bold text-slate-800">
              No inventory items match this filter.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Try clearing your search or adding daily stock in the Add / Import tab.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              Daily shop inventory triage queue with stock levels, expiry risk, and recommended actions
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-xs font-bold uppercase tracking-wider text-slate-700">
                <th scope="col" className="px-4 py-3">
                  Product &amp; SKU
                </th>
                <th scope="col" className="px-4 py-3">
                  Triage Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Stock / Velocity
                </th>
                <th scope="col" className="px-4 py-3">
                  Expiry &amp; Margin
                </th>
                <th scope="col" className="px-4 py-3">
                  Recommended Action
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredItems.map((item) => {
                const meta = STATUS_META[item.status];
                const StatusIcon = meta.icon;
                const isBusy = busyId === item.id;
                return (
                  <tr
                    key={item.id}
                    className="align-top transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        <span className="font-mono font-semibold text-slate-700">
                          {item.sku}
                        </span>{" "}
                        &bull; {item.category}
                      </p>
                      {item.supplierName && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          Supplier: {item.supplierName}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${meta.badgeClass}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {meta.label}
                      </span>
                      {item.capitalAtRisk > 0 && (
                        <p className="mt-1.5 text-xs font-bold text-slate-800">
                          {formatMoney(item.capitalAtRisk, shop.currencySymbol)}{" "}
                          <span className="font-medium text-slate-600">
                            {item.status === "stockout_risk"
                              ? "est. lost profit"
                              : "cost at risk"}
                          </span>
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-1.5 py-1">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => handleStepQuantity(item, -1)}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="rounded p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[3.5rem] text-center text-xs font-extrabold text-slate-900">
                          {item.quantity} {item.unit}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStepQuantity(item, 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="rounded p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-slate-600">
                        {item.avgDailySales}/day &bull;{" "}
                        {item.daysOfSupply !== null
                          ? `${item.daysOfSupply}d cover`
                          : "No daily sales"}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-bold text-slate-900">
                        {formatShortDate(item.expiryDate)}
                      </p>
                      {item.daysToExpiry !== null && (
                        <p
                          className={`mt-0.5 font-semibold ${
                            item.daysToExpiry <= 3
                              ? "text-red-800"
                              : "text-slate-600"
                          }`}
                        >
                          {item.daysToExpiry <= 0
                            ? "Due today / expired"
                            : `${item.daysToExpiry} day${item.daysToExpiry === 1 ? "" : "s"} left`}
                        </p>
                      )}
                      <p className="mt-1 font-medium text-slate-700">
                        MRP {formatMoney(item.sellingPrice, shop.currencySymbol)}{" "}
                        (Cost {formatMoney(item.unitCost, shop.currencySymbol)} &bull;{" "}
                        {item.grossMarginPercent}%)
                      </p>
                    </td>

                    <td className="max-w-xs px-4 py-3.5">
                      <p className="text-xs leading-relaxed font-medium text-slate-800">
                        {item.reason}
                      </p>
                      {item.recommendedReorderQty > 0 && (
                        <p className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-950">
                          Reorder +{item.recommendedReorderQty} {item.unit}
                        </p>
                      )}
                      {item.suggestedDiscountPercent > 0 && (
                        <p className="mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-950">
                          Suggested clearance: {item.suggestedDiscountPercent}% OFF
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {(item.status === "expiring_soon" ||
                          item.status === "dead_stock" ||
                          item.status === "healthy") && (
                          <button
                            type="button"
                            onClick={() => onPromoteItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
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
                          className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800 disabled:opacity-40"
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
        )}
      </div>
    </section>
  );
}
