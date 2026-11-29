"use client";

import { useEffect, useRef, useState } from "react";
import { Settings, X } from "lucide-react";
import { DEFAULT_THRESHOLDS_BY_SHOP_TYPE } from "@/domain/schemas";
import type { PromoLanguage, ShopProfile, ShopType } from "@/domain/types";

interface ShopSettingsModalProps {
  shop: ShopProfile;
  open: boolean;
  onClose: () => void;
  onSave: (updated: Omit<ShopProfile, "shopId" | "updatedAt">) => Promise<void>;
}

export function ShopSettingsModal({
  shop,
  open,
  onClose,
  onSave,
}: ShopSettingsModalProps) {
  const [name, setName] = useState(shop.name);
  const [shopType, setShopType] = useState<ShopType>(shop.shopType);
  const [locality, setLocality] = useState(shop.locality);
  const [whatsappNumber, setWhatsappNumber] = useState(shop.whatsappNumber);
  const [pickupHours, setPickupHours] = useState(shop.pickupHours);
  const [currencySymbol, setCurrencySymbol] = useState(shop.currencySymbol);
  const [defaultLanguage, setDefaultLanguage] = useState<PromoLanguage>(
    shop.defaultLanguage,
  );
  const [expiryWarningDays, setExpiryWarningDays] = useState(
    shop.thresholds.expiryWarningDays,
  );
  const [stockoutLeadTimeDays, setStockoutLeadTimeDays] = useState(
    shop.thresholds.stockoutLeadTimeDays,
  );
  const [fastMoverMinDailySales, setFastMoverMinDailySales] = useState(
    shop.thresholds.fastMoverMinDailySales,
  );
  const [deadStockDaysOfSupply, setDeadStockDaysOfSupply] = useState(
    shop.thresholds.deadStockDaysOfSupply,
  );
  const [targetReorderCoverDays, setTargetReorderCoverDays] = useState(
    shop.thresholds.targetReorderCoverDays,
  );
  const [minMarginFloorPercent, setMinMarginFloorPercent] = useState(
    shop.thresholds.minMarginFloorPercent,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(shop.name);
    setShopType(shop.shopType);
    setLocality(shop.locality);
    setWhatsappNumber(shop.whatsappNumber);
    setPickupHours(shop.pickupHours);
    setCurrencySymbol(shop.currencySymbol);
    setDefaultLanguage(shop.defaultLanguage);
    setExpiryWarningDays(shop.thresholds.expiryWarningDays);
    setStockoutLeadTimeDays(shop.thresholds.stockoutLeadTimeDays);
    setFastMoverMinDailySales(shop.thresholds.fastMoverMinDailySales);
    setDeadStockDaysOfSupply(shop.thresholds.deadStockDaysOfSupply);
    setTargetReorderCoverDays(shop.thresholds.targetReorderCoverDays);
    setMinMarginFloorPercent(shop.thresholds.minMarginFloorPercent);
    setError(null);
    firstInputRef.current?.focus();
  }, [open, shop]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function applyShopTypeDefaults(nextType: ShopType) {
    setShopType(nextType);
    const defaults = DEFAULT_THRESHOLDS_BY_SHOP_TYPE[nextType];
    setExpiryWarningDays(defaults.expiryWarningDays);
    setStockoutLeadTimeDays(defaults.stockoutLeadTimeDays);
    setFastMoverMinDailySales(defaults.fastMoverMinDailySales);
    setDeadStockDaysOfSupply(defaults.deadStockDaysOfSupply);
    setTargetReorderCoverDays(defaults.targetReorderCoverDays);
    setMinMarginFloorPercent(defaults.minMarginFloorPercent);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name,
        shopType,
        locality,
        whatsappNumber,
        pickupHours,
        currencySymbol,
        defaultLanguage,
        thresholds: {
          expiryWarningDays: Number(expiryWarningDays),
          stockoutLeadTimeDays: Number(stockoutLeadTimeDays),
          fastMoverMinDailySales: Number(fastMoverMinDailySales),
          deadStockDaysOfSupply: Number(deadStockDaysOfSupply),
          targetReorderCoverDays: Number(targetReorderCoverDays),
          minMarginFloorPercent: Number(minMarginFloorPercent),
        },
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save shop settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-settings-title"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-300 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <h2
            id="shop-settings-title"
            className="flex items-center gap-2 text-lg font-extrabold text-slate-900"
          >
            <Settings className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            Shop Profile &amp; Triage Thresholds
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shop settings"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-shop-name"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Shop Name
              </label>
              <input
                ref={firstInputRef}
                id="settings-shop-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="settings-shop-type"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Business Category
              </label>
              <select
                id="settings-shop-type"
                value={shopType}
                onChange={(e) => applyShopTypeDefaults(e.target.value as ShopType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="grocery">Neighborhood Grocery / Kirana</option>
                <option value="bakery">Local Bakery</option>
                <option value="pharmacy">Community Pharmacy</option>
                <option value="boutique">Local Boutique</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-locality"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Neighborhood / Locality
              </label>
              <input
                id="settings-locality"
                type="text"
                required
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="settings-whatsapp"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Shop WhatsApp Number
              </label>
              <input
                id="settings-whatsapp"
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+91 98230 77412"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="settings-hours"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Store / Pickup Hours
              </label>
              <input
                id="settings-hours"
                type="text"
                required
                value={pickupHours}
                onChange={(e) => setPickupHours(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-currency"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Currency
                </label>
                <input
                  id="settings-currency"
                  type="text"
                  required
                  maxLength={4}
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-language"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Promo Language
                </label>
                <select
                  id="settings-language"
                  value={defaultLanguage}
                  onChange={(e) =>
                    setDefaultLanguage(e.target.value as PromoLanguage)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="english">English</option>
                  <option value="hinglish">Hinglish</option>
                  <option value="hindi">Hindi</option>
                </select>
              </div>
            </div>
          </div>

          <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <legend className="px-2 text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Transparent Stock Triage Thresholds
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="th-expiry"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Expiry Alert (days)
                </label>
                <input
                  id="th-expiry"
                  type="number"
                  min={1}
                  max={180}
                  value={expiryWarningDays}
                  onChange={(e) => setExpiryWarningDays(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="th-lead"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Reorder Lead Time (days)
                </label>
                <input
                  id="th-lead"
                  type="number"
                  min={1}
                  max={60}
                  value={stockoutLeadTimeDays}
                  onChange={(e) =>
                    setStockoutLeadTimeDays(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="th-fast"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Fast-Mover Min (units/day)
                </label>
                <input
                  id="th-fast"
                  type="number"
                  step="0.5"
                  min={0.1}
                  value={fastMoverMinDailySales}
                  onChange={(e) =>
                    setFastMoverMinDailySales(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="th-dead"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Dead Stock Threshold (days)
                </label>
                <input
                  id="th-dead"
                  type="number"
                  min={7}
                  max={365}
                  value={deadStockDaysOfSupply}
                  onChange={(e) =>
                    setDeadStockDaysOfSupply(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="th-cover"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Reorder Cover Target (days)
                </label>
                <input
                  id="th-cover"
                  type="number"
                  min={2}
                  max={120}
                  value={targetReorderCoverDays}
                  onChange={(e) =>
                    setTargetReorderCoverDays(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="th-margin"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Min Margin Guardrail (%)
                </label>
                <input
                  id="th-margin"
                  type="number"
                  min={0}
                  max={80}
                  value={minMarginFloorPercent}
                  onChange={(e) =>
                    setMinMarginFloorPercent(Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Profile & Recalculate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
