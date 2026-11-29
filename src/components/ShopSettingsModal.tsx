"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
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
  }, [open, shop]);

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
        err instanceof Error ? err.message : "Could not save store settings.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4">
            <div>
              <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                <Settings className="h-4 w-4 text-zinc-700" aria-hidden="true" />
                Store Profile &amp; Alert Rules
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-zinc-600">
                Customize your store details and stock triage sensitivity.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close store settings"
                className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-shop-name"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Shop Name
                </label>
                <input
                  id="settings-shop-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-shop-type"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Store Category
                </label>
                <select
                  id="settings-shop-type"
                  value={shopType}
                  onChange={(e) =>
                    applyShopTypeDefaults(e.target.value as ShopType)
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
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
                  className="block text-xs font-medium text-zinc-700"
                >
                  Neighborhood / Locality
                </label>
                <input
                  id="settings-locality"
                  type="text"
                  required
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-whatsapp"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Shop WhatsApp Number
                </label>
                <input
                  id="settings-whatsapp"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+91 98230 77412"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-hours"
                  className="block text-xs font-medium text-zinc-700"
                >
                  Store / Pickup Hours
                </label>
                <input
                  id="settings-hours"
                  type="text"
                  required
                  value={pickupHours}
                  onChange={(e) => setPickupHours(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-currency"
                    className="block text-xs font-medium text-zinc-700"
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-language"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Promo Language
                  </label>
                  <select
                    id="settings-language"
                    value={defaultLanguage}
                    onChange={(e) =>
                      setDefaultLanguage(e.target.value as PromoLanguage)
                    }
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950"
                  >
                    <option value="english">English</option>
                    <option value="hinglish">Hinglish</option>
                    <option value="hindi">Hindi</option>
                  </select>
                </div>
              </div>
            </div>

            <fieldset className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
              <legend className="px-1.5 text-xs font-semibold text-zinc-800">
                Triage Thresholds
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="th-expiry"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Expiry Alert (days)
                  </label>
                  <input
                    id="th-expiry"
                    type="number"
                    min={1}
                    max={180}
                    value={expiryWarningDays}
                    onChange={(e) =>
                      setExpiryWarningDays(Number(e.target.value))
                    }
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="th-lead"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Restock Lead (days)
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="th-fast"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Fast-Mover (/day)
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="th-dead"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Slow Stock (days)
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="th-cover"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Reorder Cover (days)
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="th-margin"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Min Margin (%)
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
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                </div>
              </div>
            </fieldset>

            <div className="flex justify-end gap-2.5 border-t border-zinc-200 pt-4">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
