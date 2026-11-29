"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Compass,
  History,
  ListChecks,
  MapPin,
  Megaphone,
  Plus,
  PlusCircle,
  Settings,
} from "lucide-react";
import { runStockTriage } from "@/domain/triage";
import type {
  InventoryItemInput,
  PromoCampaign,
  SamplePresetKey,
  ShopProfile,
  TriageStatus,
  TriageSummary,
  TriagedInventoryItem,
} from "@/domain/types";
import { cn } from "@/lib/cn";
import { CampaignHistory } from "./CampaignHistory";
import { GuidedTour, type TourStep } from "./GuidedTour";
import { InventoryManager } from "./InventoryManager";
import { PromoStudio } from "./PromoStudio";
import { ShopSettingsModal } from "./ShopSettingsModal";
import { SummaryStrip } from "./SummaryStrip";
import { TriageQueue } from "./TriageQueue";

type WorkspaceTab = "triage" | "promo" | "ingest" | "history";

const SHOP_ID_STORAGE_KEY = "shopsense_workspace_id_v1";
const TOUR_SEEN_KEY = "shopsense_tour_seen_v1";
const WORKSPACE_CACHE_KEY = "shopsense_workspace_cache_v1";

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

const TAB_TITLES: Record<WorkspaceTab, { title: string; subtitle: string }> = {
  triage: {
    title: "Stock Triage",
    subtitle: "Prioritized expiry, stockout, and slow-mover alerts",
  },
  promo: {
    title: "Promo Studio",
    subtitle: "Margin-safe WhatsApp broadcasts & printable countertop posters",
  },
  ingest: {
    title: "Add Stock",
    subtitle: "Scan register notes, import CSV spreadsheets, or log deliveries",
  },
  history: {
    title: "Saved Promos",
    subtitle: "Reprint posters or reshare previous neighborhood campaigns",
  },
};

function BrandLogoMark() {
  return (
    <div
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white shadow-xs"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="2" y="2" width="5" height="5" rx="1.2" fill="#FFFFFF" />
        <rect x="9" y="2" width="5" height="5" rx="1.2" fill="#10B981" />
        <rect x="2" y="9" width="5" height="5" rx="1.2" fill="#A1A1AA" />
        <rect x="9" y="9" width="5" height="5" rx="1.2" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Preparing store dashboard"
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white p-4"
          >
            <div className="h-3 w-20 rounded bg-zinc-200" />
            <div className="mt-4 h-7 w-14 rounded bg-zinc-200" />
            <div className="mt-3 h-2.5 w-28 rounded bg-zinc-100" />
          </div>
        ))}
      </div>
      <div className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-white p-4" />
      <div className="h-72 animate-pulse rounded-xl border border-zinc-200 bg-white p-5">
        <div className="h-4 w-44 rounded bg-zinc-200" />
        <div className="mt-5 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-11 rounded-lg bg-zinc-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ShopSenseWorkspace() {
  const [shopId, setShopId] = useState<string>("default-shop");
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [items, setItems] = useState<TriagedInventoryItem[]>([]);
  const [summary, setSummary] = useState<TriageSummary | null>(null);
  const [campaigns, setCampaigns] = useState<PromoCampaign[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("triage");
  const [statusFilter, setStatusFilter] = useState<TriageStatus | "all">("all");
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
  const [tourOpen, setTourOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const notify = useCallback((message: string) => {
    setStatusMessage(message);
  }, []);

  const persistClientCache = useCallback(
    (
      nextShop: ShopProfile,
      nextItems: TriagedInventoryItem[],
      nextSummary: TriageSummary,
      nextCampaigns: PromoCampaign[],
    ) => {
      try {
        window.sessionStorage.setItem(
          WORKSPACE_CACHE_KEY,
          JSON.stringify({
            shop: nextShop,
            items: nextItems,
            summary: nextSummary,
            campaigns: nextCampaigns,
          }),
        );
      } catch {
        // Ignore storage quota issues
      }
    },
    [],
  );

  const loadWorkspace = useCallback(
    async (workspaceId: string, silent: boolean = false) => {
      if (!silent) setLoading(true);
      setErrorBanner(null);
      try {
        const res = await fetch("/api/workspace", {
          headers: { "x-shop-id": workspaceId },
          cache: "no-store",
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to load store workspace.");
        }

        const loadedShop = data.shop as ShopProfile;
        const loadedItems = (data.items as TriagedInventoryItem[]) ?? [];
        const loadedSummary = data.summary as TriageSummary;
        const loadedCampaigns = (data.campaigns as PromoCampaign[]) ?? [];

        setShop(loadedShop);
        setItems(loadedItems);
        setSummary(loadedSummary);
        setCampaigns(loadedCampaigns);
        if (loadedCampaigns[0]) {
          setActiveCampaign((prev) => prev ?? loadedCampaigns[0] ?? null);
        }
        persistClientCache(
          loadedShop,
          loadedItems,
          loadedSummary,
          loadedCampaigns,
        );
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : "Could not refresh your store right now. Please try again.",
        );
      } finally {
        setLoading(false);
      }
    },
    [persistClientCache],
  );

  useEffect(() => {
    const id = getOrCreateClientShopId();
    setShopId(id);

    let hydratedFromCache = false;
    try {
      const raw = window.sessionStorage.getItem(WORKSPACE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          shop?: ShopProfile;
          items?: TriagedInventoryItem[];
          summary?: TriageSummary;
          campaigns?: PromoCampaign[];
        };
        if (parsed.shop && parsed.summary && Array.isArray(parsed.items)) {
          setShop(parsed.shop);
          setItems(parsed.items);
          setSummary(parsed.summary);
          setCampaigns(parsed.campaigns ?? []);
          if (parsed.campaigns?.[0]) {
            setActiveCampaign(parsed.campaigns[0]);
          }
          setLoading(false);
          hydratedFromCache = true;
        }
      }
    } catch {
      // Ignore corrupt cache
    }

    void loadWorkspace(id, hydratedFromCache);
  }, [loadWorkspace]);

  useEffect(() => {
    if (loading || !shop) return;
    if (typeof window === "undefined") return;
    const seen = window.localStorage.getItem(TOUR_SEEN_KEY);
    if (!seen) {
      const timer = window.setTimeout(() => setTourOpen(true), 450);
      return () => window.clearTimeout(timer);
    }
  }, [loading, shop]);

  function handleCloseTour() {
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, "1");
    } catch {
      // Ignore storage issues
    }
  }

  const tourSteps: TourStep[] = useMemo(
    () => [
      {
        id: "switch-store",
        targetSelector: '[data-tour="shop-switcher"]',
        title: "1. Switch Neighborhood Store",
        description:
          "Toggle between Grocery, Bakery, or Pharmacy presets anytime to see live expiry, stockout, and slow-stock alerts.",
        actionHint: "Switch store",
      },
      {
        id: "shelf-pulse",
        targetSelector: '[data-tour="health-cards"]',
        title: "2. Monitor & Filter Risk",
        description:
          "See expiring batches, stockout alerts, and locked working capital in real time. Click any card to filter the queue.",
        actionHint: "Click to filter",
      },
      {
        id: "launch-promo",
        targetSelector:
          '[data-tour="first-promo-btn"], [data-tour="first-promo-mobile"]',
        title: "3. Launch AI Local Promos",
        description:
          "Click Create Promo on any at-risk item to craft a margin-safe WhatsApp broadcast and printable countertop poster.",
        actionHint: "Click here!",
      },
      {
        id: "add-stock",
        targetSelector:
          '[data-tour="desktop-tab-ingest"], [data-tour="mobile-tab-ingest"]',
        title: "4. Digitize Notes or CSVs",
        description:
          "Paste rough register notes, attach a paper ledger photo, or upload a spreadsheet to update shelves in seconds.",
        actionHint: "Add stock",
      },
    ],
    [],
  );

  const handleTourStepChange = useCallback((stepId: string) => {
    if (stepId === "launch-promo" || stepId === "shelf-pulse") {
      setActiveTab("triage");
      setStatusFilter("all");
    }
  }, []);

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
        throw new Error(data.error || "Unable to switch store preset.");
      }
      setShop(data.shop as ShopProfile);
      setItems(data.items as TriagedInventoryItem[]);
      setSummary(data.summary as TriageSummary);
      setStatusFilter("all");
      setPreselectedItemId(null);
      setActiveTab("triage");
      persistClientCache(
        data.shop as ShopProfile,
        data.items as TriagedInventoryItem[],
        data.summary as TriageSummary,
        campaigns,
      );
      notify(`Switched to ${data.shop.name}.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not switch demo store.",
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
      throw new Error(data.error || "Unable to save store settings.");
    }
    const nextShop = data.shop as ShopProfile;
    const { triaged, summary: nextSummary } = runStockTriage(
      items,
      nextShop.thresholds,
    );
    setShop(nextShop);
    setItems(triaged);
    setSummary(nextSummary);
    persistClientCache(nextShop, triaged, nextSummary, campaigns);
    notify("Store profile and alert rules updated.");
  }

  async function handleUpdateQuantity(itemId: string, nextQuantity: number) {
    if (!shop || !summary) return;
    const prevItems = items;
    const prevSummary = summary;

    const optimisticRaw = items.map((item) =>
      item.id === itemId ? { ...item, quantity: nextQuantity } : item,
    );
    const optimistic = runStockTriage(optimisticRaw, shop.thresholds);
    setItems(optimistic.triaged);
    setSummary(optimistic.summary);

    try {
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
        throw new Error(data.error || "Unable to update stock count.");
      }
      setItems(data.items as TriagedInventoryItem[]);
      setSummary(data.summary as TriageSummary);
      persistClientCache(
        shop,
        data.items as TriagedInventoryItem[],
        data.summary as TriageSummary,
        campaigns,
      );
      notify("Stock count updated.");
    } catch (err) {
      setItems(prevItems);
      setSummary(prevSummary);
      setErrorBanner(
        err instanceof Error ? err.message : "Could not save stock update.",
      );
    }
  }

  async function handleDeleteItem(itemId: string, itemName: string) {
    if (!shop || !summary) return;
    const prevItems = items;
    const prevSummary = summary;

    const remaining = items.filter((item) => item.id !== itemId);
    const optimistic = runStockTriage(remaining, shop.thresholds);
    setItems(optimistic.triaged);
    setSummary(optimistic.summary);

    try {
      const res = await fetch(`/api/inventory/${itemId}`, {
        method: "DELETE",
        headers: { "x-shop-id": shopId },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to remove item.");
      }
      setItems(data.items as TriagedInventoryItem[]);
      setSummary(data.summary as TriageSummary);
      persistClientCache(
        shop,
        data.items as TriagedInventoryItem[],
        data.summary as TriageSummary,
        campaigns,
      );
      notify(`Removed "${itemName}".`);
    } catch (err) {
      setItems(prevItems);
      setSummary(prevSummary);
      setErrorBanner(
        err instanceof Error ? err.message : "Could not delete item.",
      );
    }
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
      throw new Error(data.error || "Could not save item.");
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    setActiveTab("triage");
    setStatusFilter("all");
    if (shop) {
      persistClientCache(
        shop,
        data.items as TriagedInventoryItem[],
        data.summary as TriageSummary,
        campaigns,
      );
    }
    notify(`Added "${item.name}" to your store.`);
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
      throw new Error(data.error || "Could not import items.");
    }
    setItems(data.items as TriagedInventoryItem[]);
    setSummary(data.summary as TriageSummary);
    setActiveTab("triage");
    setStatusFilter("all");
    if (shop) {
      persistClientCache(
        shop,
        data.items as TriagedInventoryItem[],
        data.summary as TriageSummary,
        campaigns,
      );
    }
    notify(`Added ${data.importedCount} item(s) to shelf triage.`);
  }

  function handlePromoteItem(item: TriagedInventoryItem) {
    setPreselectedItemId(item.id);
    setActiveTab("promo");
    notify(`Loaded "${item.name}" in Promo Studio.`);
  }

  function handleCampaignGenerated(campaign: PromoCampaign) {
    const nextCampaigns = [campaign, ...campaigns];
    setActiveCampaign(campaign);
    setCampaigns(nextCampaigns);
    if (shop && summary) {
      persistClientCache(shop, items, summary, nextCampaigns);
    }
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
      setErrorBanner("Could not delete saved promotion.");
      return;
    }
    const nextCampaigns = campaigns.filter((c) => c.id !== campaignId);
    setCampaigns(nextCampaigns);
    if (activeCampaign?.id === campaignId) {
      setActiveCampaign(null);
    }
    if (shop && summary) {
      persistClientCache(shop, items, summary, nextCampaigns);
    }
    notify("Saved promotion removed.");
  }

  const urgentCount = (summary?.expiringCount ?? 0) + (summary?.stockoutRiskCount ?? 0);

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    mobileLabel: string;
    icon: typeof ListChecks;
    badge?: number;
  }> = [
    {
      id: "triage",
      label: "Stock Triage",
      mobileLabel: "Triage",
      icon: ListChecks,
      badge: urgentCount > 0 ? urgentCount : undefined,
    },
    {
      id: "promo",
      label: "Promo Studio",
      mobileLabel: "Promos",
      icon: Megaphone,
    },
    {
      id: "ingest",
      label: "Add Stock",
      mobileLabel: "Add",
      icon: PlusCircle,
    },
    {
      id: "history",
      label: "Saved Promos",
      mobileLabel: "Saved",
      icon: History,
      badge: campaigns.length > 0 ? campaigns.length : undefined,
    },
  ];

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = (currentIndex + delta + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      document.getElementById(`tab-${nextTab.id}`)?.focus();
    }
  }

  const activeMeta = TAB_TITLES[activeTab];

  return (
    <div className="flex min-h-screen bg-[#F7F7F8] pb-20 lg:pb-0">
      {/* Desktop Left Sidebar Rail (Linear / shadcn-admin Architecture) */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r border-zinc-200/90 bg-white lg:flex">
        <div className="p-4">
          {/* Brand Lockup */}
          <div className="flex items-center gap-2.5 px-2 py-1">
            <BrandLogoMark />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-zinc-950">
                ShopSense
              </p>
              <p className="text-[11px] font-medium text-zinc-500">
                Local Retail Copilot
              </p>
            </div>
          </div>

          {/* Store Switcher */}
          <div className="mt-5">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Demo Store
            </p>
            <div
              data-tour="shop-switcher"
              role="group"
              aria-label="Switch sample local store"
              className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1"
            >
              {PRESET_OPTIONS.map((preset) => {
                const active = shop?.shopType === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={seedingPreset !== null}
                    onClick={() => handleLoadPreset(preset.key)}
                    className={cn(
                      "rounded-md py-1.5 text-[11px] font-semibold transition",
                      active
                        ? "bg-white text-zinc-950 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-950",
                    )}
                  >
                    {seedingPreset === preset.key ? "..." : preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary workspace sections"
            className="mt-6"
          >
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Workspace
            </p>
            <div
              role="tablist"
              aria-orientation="vertical"
              aria-label="ShopSense sections"
              className="mt-1.5 space-y-1"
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
                    data-tour={
                      tab.id === "ingest" ? "desktop-tab-ingest" : undefined
                    }
                    aria-selected={selected}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, index)}
                    className={cn(
                      "relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition",
                      selected
                        ? "text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-950",
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="sidebarNavIndicator"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-lg bg-zinc-100 ring-1 ring-zinc-200/80"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5">
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          selected ? "text-emerald-700" : "text-zinc-500",
                        )}
                        aria-hidden="true"
                      />
                      {tab.label}
                    </span>
                    {tab.badge !== undefined && (
                      <span
                        className={cn(
                          "relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold",
                          tab.id === "triage"
                            ? "bg-red-100 text-red-800"
                            : "bg-zinc-200 text-zinc-800",
                        )}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Sidebar Footer: Active Store + Tour + Settings */}
        <div className="border-t border-zinc-200/90 p-4 space-y-2.5">
          {shop && (
            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/80 p-3">
              <p className="truncate text-xs font-semibold text-zinc-950">
                {shop.name}
              </p>
              <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-zinc-600">
                <MapPin className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
                {shop.locality}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
            >
              <Compass className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Tour
            </button>
            {shop && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
              >
                <Settings className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
                Rules
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Right Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Sticky Top Utility Header */}
        <header className="no-print sticky top-0 z-30 border-b border-zinc-200/90 bg-white/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {/* Mobile Brand / Desktop Page Title */}
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="lg:hidden">
                <BrandLogoMark />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-zinc-950">
                  <span className="lg:hidden">ShopSense</span>
                  <span className="hidden lg:inline">{activeMeta.title}</span>
                </h1>
                <p className="truncate text-xs text-zinc-600">
                  <span className="lg:hidden">
                    {shop ? shop.name : "Local Retail Copilot"}
                  </span>
                  <span className="hidden lg:inline">
                    {activeMeta.subtitle}
                  </span>
                </p>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                aria-label="Start interactive guided tour"
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 lg:hidden"
              >
                <Compass className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Tour
              </button>

              {shop && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open store settings"
                  className="inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-700 hover:bg-zinc-50 lg:hidden"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveTab("ingest")}
                className="hidden items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Stock
              </button>
            </div>
          </div>

          {/* Mobile Store Preset Bar (< lg) */}
          <div className="border-t border-zinc-100 bg-zinc-50/90 px-4 py-2 lg:hidden">
            <div
              data-tour="shop-switcher"
              role="group"
              aria-label="Switch sample local store"
              className="mx-auto grid max-w-md grid-cols-3 gap-1 rounded-lg bg-zinc-200/70 p-0.5"
            >
              {PRESET_OPTIONS.map((preset) => {
                const active = shop?.shopType === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={seedingPreset !== null}
                    onClick={() => handleLoadPreset(preset.key)}
                    className={cn(
                      "rounded-md py-1 text-xs font-semibold transition",
                      active
                        ? "bg-white text-zinc-950 shadow-2xs"
                        : "text-zinc-600",
                    )}
                  >
                    {seedingPreset === preset.key ? "..." : preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6"
        >
          {/* Polite live notification toast */}
          <div
            role="status"
            aria-live="polite"
            className={
              statusMessage
                ? "no-print mb-4 flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-950"
                : "sr-only"
            }
          >
            <span>{statusMessage}</span>
            {statusMessage && (
              <button
                type="button"
                onClick={() => setStatusMessage("")}
                className="ml-4 text-emerald-900 underline"
              >
                Dismiss
              </button>
            )}
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="no-print mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="ml-4 underline"
              >
                Close
              </button>
            </div>
          )}

          {loading || !shop || !summary ? (
            <WorkspaceSkeleton />
          ) : (
            <>
              <div className="no-print">
                <SummaryStrip
                  summary={summary}
                  currencySymbol={shop.currencySymbol}
                  activeFilter={activeTab === "triage" ? statusFilter : "all"}
                  onSelectFilter={(next) => {
                    setActiveTab("triage");
                    setStatusFilter(next);
                  }}
                />
              </div>

              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {activeTab === "triage" && (
                  <div
                    id="panel-triage"
                    role="tabpanel"
                    aria-labelledby="tab-triage"
                  >
                    <TriageQueue
                      shop={shop}
                      items={items}
                      statusFilter={statusFilter}
                      onStatusFilterChange={setStatusFilter}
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
              </motion.div>

              <ShopSettingsModal
                shop={shop}
                open={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                onSave={handleSaveSettings}
              />

              <GuidedTour
                steps={tourSteps}
                open={tourOpen}
                onClose={handleCloseTour}
                onStepChange={handleTourStepChange}
              />
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-200 bg-white/95 px-2 py-1.5 backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-tour={
                  tab.id === "ingest" ? "mobile-tab-ingest" : undefined
                }
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-semibold transition",
                  active
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100",
                )}
              >
                <Icon
                  className={cn("h-4 w-4", active && "text-emerald-400")}
                  aria-hidden="true"
                />
                <span>{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
