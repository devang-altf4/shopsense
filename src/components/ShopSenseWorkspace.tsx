"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Database,
  History,
  ListChecks,
  Megaphone,
  PlusCircle,
  Settings,
  Store,
} from "lucide-react";
import type {
  InventoryItemInput,
  PromoCampaign,
  SamplePresetKey,
  ShopProfile,
  TriageSummary,
  TriagedInventoryItem,
} from "@/domain/types";
import { CampaignHistory } from "./CampaignHistory";
import { InventoryManager } from "./InventoryManager";
import { PromoStudio } from "./PromoStudio";
import { ShopSettingsModal } from "./ShopSettingsModal";
import { SummaryStrip } from "./SummaryStrip";
import { TriageQueue } from "./TriageQueue";

type WorkspaceTab = "triage" | "promo" | "ingest" | "history";

const SHOP_ID_STORAGE_KEY = "shopsense_workspace_id_v1";

function getOrCreateClientShopId(): string {
  if (typeof window === "undefined") return "default-shop";
  const existing = window.localStorage.getItem(SHOP_ID_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
    return existing;
  }
  const generated = `shop_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  window.localStorage.setItem(SHOP_ID_STORAGE_KEY, generated);
  return generated;
}

const PRESET_OPTIONS: Array<{ key: SamplePresetKey; label: string }> = [
  { key: "grocery", label: "Grocery" },
  { key: "bakery", label: "Bakery" },
  { key: "pharmacy", label: "Pharmacy" },
];

export function ShopSenseWorkspace() {
  const [shopId, setShopId] = useState<string>("default-shop");
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [items, setItems] = useState<TriagedInventoryItem[]>([]);
  const [summary, setSummary] = useState<TriageSummary | null>(null);
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("triage");
  const [preselectedItemId, setPreselectedItemId] = useState<string | null>(
    null,
  );
  const [activeCampaign, setActiveCampaign] = useState<PromoCampaign | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [seedingPreset, setSeedingPreset] = useState<SamplePresetKey | null>(
    null,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const notify = useCallback((message: string) => {
    setStatusMessage(message);
  }, []);

  const loadWorkspace = useCallback(async (workspaceId: string) => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [invRes, promoRes] = await Promise.all([
        fetch("/api/inventory", {
          headers: { "x-shop-id": workspaceId },
          cache: "no-store",
        }),
        fetch("/api/promos", {
          headers: { "x-shop-id": workspaceId },
          cache: "no-store",
        }),
      ]);

      const invData = await invRes.json();
      if (!invRes.ok) {
        throw new Error(invData.error || "Failed to load inventory workspace.");
      }

      setShop(invData.shop as ShopProfile);
      setItems((invData.items as TriagedInventoryItem[]) ?? []);
      setSummary(invData.summary as TriageSummary);

      if (promoRes.ok) {
        const promoData = await promoRes.json();
        const loadedCampaigns = (promoData.campaigns as PromoCampaign[]) ?? [];
        setCampaigns(loadedCampaigns);
        if (loadedCampaigns[0]) {
          setActiveCampaign(loadedCampaigns[0]);
        }
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Unable to connect to ShopSense backend.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = getOrCreateClientShopId();
    setShopId(id);
    void loadWorkspace(id);
  }, [loadWorkspace]);

  async function handleLoadPreset(preset: SamplePresetKey) {
    setSeedingPreset(preset);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/inventory/seed", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-shop-id": shopId,
        },
        body: JSON.stringify({ preset }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to load sample shop preset.");
      }
      setShop(data.shop as ShopProfile);
      setItems(data.items as TriagedInventoryItem[]);
      setSummary(data.summary as TriageSummary);
      setPreselectedItemId(null);
      setActiveTab("triage");
      notify(`Loaded sample ${preset} shop dataset into MongoDB Atlas.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to switch sample shop.",
      );
    } finally {
      setSeedingPreset(null);
    }
  }

  async function handleSaveSettings(
    updated: Omit<ShopProfile, "shopId" | "updatedAt">,
  ) {
    const res = await fetch("/api/shop", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": shopId,
      },
      body: JSON.stringify(updated),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Unable to save shop settings.");
    }
    await loadWorkspace(shopId);
    notify("Shop profile and triage thresholds updated.");
  }

  async function handleUpdateQuantity(itemId: string, nextQuantity: number) {
    const res = await fetch(`/api/inventory/${itemId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": shopId,
      },
      body: JSON.stringify({ quantity: nextQuantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error || "Unable to update stock count.");
      return;
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    notify("Stock count updated and triage recalculated.");
  }

  async function handleDeleteItem(itemId: string, itemName: string) {
    const res = await fetch(`/api/inventory/${itemId}`, {
      method: "DELETE",
      headers: { "x-shop-id": shopId },
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error || "Unable to delete item.");
      return;
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    notify(`Removed "${itemName}" from inventory.`);
  }

  async function handleAddItem(item: InventoryItemInput) {
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": shopId,
      },
      body: JSON.stringify(item),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to save item.");
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    setActiveTab("triage");
    notify(`Added "${item.name}" and updated stock triage.`);
  }

  async function handleBulkImport(
    batch: InventoryItemInput[],
    replaceExisting: boolean,
  ) {
    const res = await fetch("/api/inventory/import", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-shop-id": shopId,
      },
      body: JSON.stringify({ items: batch, replaceExisting }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to import items.");
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    setActiveTab("triage");
    notify(`Imported ${data.importedCount} inventory item(s) to Atlas.`);
  }

  function handlePromoteItem(item: TriagedInventoryItem) {
    setPreselectedItemId(item.id);
    setActiveTab("promo");
    notify(`Opened Promo Studio for "${item.name}".`);
  }

  function handleCampaignGenerated(campaign: PromoCampaign) {
    setActiveCampaign(campaign);
    setCampaigns((prev) => [campaign, ...prev]);
  }

  function handleOpenCampaign(campaign: PromoCampaign) {
    setActiveCampaign(campaign);
    setActiveTab("promo");
  }

  async function handleDeleteCampaign(campaignId: string) {
    const res = await fetch(`/api/promos?id=${encodeURIComponent(campaignId)}`, {
      method: "DELETE",
      headers: { "x-shop-id": shopId },
    });
    if (!res.ok) {
      setErrorBanner("Could not delete saved campaign.");
      return;
    }
    setCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
    if (activeCampaign?.id === campaignId) {
      setActiveCampaign(null);
    }
    notify("Campaign deleted from history.");
  }

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof ListChecks;
  }> = [
    { id: "triage", label: "Stock Triage", icon: ListChecks },
    { id: "promo", label: "AI Promo Studio", icon: Megaphone },
    { id: "ingest", label: "Add / Import Stock", icon: PlusCircle },
    {
      id: "history",
      label: `Campaigns (${campaigns.length})`,
      icon: History,
    },
  ];

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      const btn = document.getElementById(`tab-${nextTab.id}`);
      btn?.focus();
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="no-print border-b border-slate-300 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-sm">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight">
                  ShopSense
                </h1>
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  AI Inventory &amp; Promo Assistant
                </span>
              </div>
              <p className="text-xs font-medium text-slate-300">
                {shop
                  ? `${shop.name} • ${shop.locality}`
                  : "Loading local shop workspace..."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 p-1"
              role="group"
              aria-label="Load sample local shop dataset"
            >
              <span className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Demo Shop:
              </span>
              {PRESET_OPTIONS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  disabled={seedingPreset !== null}
                  onClick={() => handleLoadPreset(preset.key)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                    shop?.shopType === preset.key
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  {seedingPreset === preset.key ? "..." : preset.label}
                </button>
              ))}
            </div>

            {shop && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Shop Settings
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Primary workspace sections"
          className="border-t border-slate-800 bg-slate-950/60"
        >
          <div
            role="tablist"
            aria-label="ShopSense modules"
            className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pt-2 sm:px-6"
          >
            {tabs.map((tab, index) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-bold transition ${
                    selected
                      ? "border-emerald-400 bg-slate-50 text-slate-950"
                      : "border-transparent text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6"
      >
        {/* Polite live region for status updates */}
        <div
          role="status"
          aria-live="polite"
          className={
            statusMessage
              ? "no-print mb-4 flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-950"
              : "sr-only"
          }
        >
          <span>{statusMessage}</span>
          {statusMessage && (
            <button
              type="button"
              onClick={() => setStatusMessage("")}
              className="ml-4 underline hover:text-emerald-800"
            >
              Dismiss
            </button>
          )}
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="no-print mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
          >
            {errorBanner}
          </div>
        )}

        {loading || !shop || !summary ? (
          <div
            aria-busy="true"
            className="rounded-xl border border-slate-300 bg-white p-10 text-center"
          >
            <p className="text-sm font-bold text-slate-800">
              Loading your shop inventory from MongoDB Atlas...
            </p>
          </div>
        ) : (
          <>
            <div className="no-print">
              <SummaryStrip
                summary={summary}
                currencySymbol={shop.currencySymbol}
              />
            </div>

            {activeTab === "triage" && (
              <div
                id="panel-triage"
                role="tabpanel"
                aria-labelledby="tab-triage"
              >
                <TriageQueue
                  shop={shop}
                  items={items}
                  onPromoteItem={handlePromoteItem}
                  onUpdateQuantity={handleUpdateQuantity}
                  onDeleteItem={handleDeleteItem}
                  onNotify={notify}
                />
              </div>
            )}

            {activeTab === "promo" && (
              <div
                id="panel-promo"
                role="tabpanel"
                aria-labelledby="tab-promo"
              >
                <PromoStudio
                  shop={shop}
                  items={items}
                  preselectedItemId={preselectedItemId}
                  activeCampaign={activeCampaign}
                  onCampaignGenerated={handleCampaignGenerated}
                  onNotify={notify}
                />
              </div>
            )}

            {activeTab === "ingest" && (
              <div
                id="panel-ingest"
                role="tabpanel"
                aria-labelledby="tab-ingest"
              >
                <InventoryManager
                  shopId={shopId}
                  currencySymbol={shop.currencySymbol}
                  onAddItem={handleAddItem}
                  onBulkImport={handleBulkImport}
                  onNotify={notify}
                />
              </div>
            )}

            {activeTab === "history" && (
              <div
                id="panel-history"
                role="tabpanel"
                aria-labelledby="tab-history"
              >
                <CampaignHistory
                  shop={shop}
                  campaigns={campaigns}
                  onOpenCampaign={handleOpenCampaign}
                  onDeleteCampaign={handleDeleteCampaign}
                />
              </div>
            )}

            <ShopSettingsModal
              shop={shop}
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              onSave={handleSaveSettings}
            />
          </>
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs font-medium text-slate-600 sm:px-6">
          <span>
            ShopSense — Transforming daily local shop inventory into automated
            stock triage &amp; hyperlocal promotions.
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <Database className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            MongoDB Atlas + Google Gemini AI
          </span>
        </div>
      </footer>
    </div>
  );
}
