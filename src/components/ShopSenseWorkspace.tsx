"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Compass,
  History,
  ListChecks,
  Megaphone,
  PlusCircle,
  Settings,
  Sparkles,
  Store,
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

function WorkspaceSkeleton() {
  return (
    <div aria-busy="true" aria-label="Preparing store dashboard" className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-8 w-16 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="h-5 w-52 rounded bg-slate-200" />
        <div className="mt-5 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-12 rounded-xl bg-slate-100" />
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

    // Instant paint from session cache if returning within the same tab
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

  // Launch interactive guided tour once for first-time visitors after content renders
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
      // Ignore storage failures
    }
  }

  const tourSteps: TourStep[] = useMemo(() => {
    const isMobile =
      typeof window !== "undefined" && window.innerWidth < 1024;
    return [
      {
        id: "switch-store",
        targetSelector: '[data-tour="shop-switcher"]',
        title: "1. Try Any Neighborhood Store",
        description:
          "Switch instantly between Grocery, Bakery, or Pharmacy to explore real shelf-expiry, stockout, and slow-stock alerts.",
        actionHint: "Switch store",
      },
      {
        id: "shelf-pulse",
        targetSelector: '[data-tour="health-cards"]',
        title: "2. Tap Cards to Filter Risks",
        description:
          "Spot expiring stock, fast-mover stockouts, and locked working capital in one glance. Tap any card to filter the action list.",
        actionHint: "Tap to filter",
      },
      {
        id: "launch-promo",
        targetSelector: isMobile
          ? '[data-tour="first-promo-mobile"]'
          : '[data-tour="first-promo-btn"]',
        title: "3. Turn Expiring Stock Into Cash",
        description:
          "Click Create Promo on any at-risk item to craft a margin-safe WhatsApp broadcast and printable countertop poster with AI.",
        actionHint: "Click here!",
      },
      {
        id: "add-stock",
        targetSelector: isMobile
          ? '[data-tour="mobile-tab-ingest"]'
          : '[data-tour="desktop-tab-ingest"]',
        title: "4. Digitize Paper Notes or CSVs",
        description:
          "Snap a photo of your stock register, paste rough daily notes, or upload a spreadsheet — ShopSense structures everything for you.",
        actionHint: "Add stock",
      },
    ];
  }, []);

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

    // Instant 0ms optimistic recalculation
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

    // Optimistic removal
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
    notify(`Added ${data.importedCount} item(s) to your shelf triage.`);
  }

  function handlePromoteItem(item: TriagedInventoryItem) {
    setPreselectedItemId(item.id);
    setActiveTab("promo");
    notify(`Ready to craft a promo for "${item.name}".`);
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

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    mobileLabel: string;
    icon: typeof ListChecks;
  }> = [
    {
      id: "triage",
      label: "Today's Actions",
      mobileLabel: "Actions",
      icon: ListChecks,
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
      mobileLabel: "Add Stock",
      icon: PlusCircle,
    },
    {
      id: "history",
      label: `Saved (${campaigns.length})`,
      mobileLabel: "Saved",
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
      document.getElementById(`tab-${nextTab.id}`)?.focus();
    }
  }

  return (
    <div className="flex min-h-screen flex-col pb-20 md:pb-0">
      {/* Sleek Obsidian-Emerald Hero Header */}
      <header className="no-print relative overflow-hidden bg-gradient-to-br from-[#070D19] via-[#0B1726] to-[#082420] text-white shadow-lg">
        {/* Subtle ambient radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-teal-400/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Brand + Active Shop */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 shadow-lg shadow-emerald-500/25">
                  <Store className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-black tracking-tight sm:text-2xl">
                      ShopSense
                    </h1>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/30">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      AI Store Copilot
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-300">
                    {shop
                      ? `${shop.name} • ${shop.locality}`
                      : "Smart inventory triage & instant neighborhood promos"}
                  </p>
                </div>
              </div>

              {/* Mobile quick controls */}
              <div className="flex items-center gap-1.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  aria-label="Start interactive guided tour"
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-2 text-xs font-extrabold text-emerald-200"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  Tour
                </button>
                {shop && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open store settings"
                    className="rounded-xl border border-white/15 bg-white/10 p-2 text-white"
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Controls: Store Switcher + Tour + Settings */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                data-tour="shop-switcher"
                className="flex flex-1 items-center gap-1 rounded-2xl border border-white/15 bg-white/10 p-1 backdrop-blur-sm sm:flex-none"
                role="group"
                aria-label="Switch sample local store"
              >
                <span className="hidden px-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 sm:inline">
                  Store:
                </span>
                {PRESET_OPTIONS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={seedingPreset !== null}
                    onClick={() => handleLoadPreset(preset.key)}
                    className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition sm:flex-none ${
                      shop?.shopType === preset.key
                        ? "bg-emerald-400 text-slate-950 shadow-sm"
                        : "text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    {seedingPreset === preset.key ? "..." : preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="hidden items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 lg:inline-flex"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                Quick Tour
              </button>

              {shop && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="hidden items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 lg:inline-flex"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  Settings
                </button>
              )}
            </div>
          </div>

          {/* Desktop Segmented Navigation */}
          <nav
            aria-label="Primary workspace sections"
            className="mt-5 hidden md:block"
          >
            <div
              role="tablist"
              aria-label="ShopSense modules"
              className="inline-flex gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1.5 backdrop-blur-sm"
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
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-extrabold transition ${
                      selected
                        ? "bg-white text-slate-950 shadow-sm"
                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${selected ? "text-emerald-700" : ""}`}
                      aria-hidden="true"
                    />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </header>

      {/* Main Workspace */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6"
      >
        {/* Polite live region toast */}
        <div
          role="status"
          aria-live="polite"
          className={
            statusMessage
              ? "no-print mb-4 flex items-center justify-between rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-950 shadow-xs"
              : "sr-only"
          }
        >
          <span>{statusMessage}</span>
          {statusMessage && (
            <button
              type="button"
              onClick={() => setStatusMessage("")}
              className="ml-4 rounded-lg px-2 py-0.5 text-emerald-900 underline hover:bg-emerald-100"
            >
              Dismiss
            </button>
          )}
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="no-print mb-4 flex items-center justify-between rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="ml-4 text-xs font-bold underline"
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
              <div id="panel-promo" role="tabpanel" aria-labelledby="tab-promo">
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

            <GuidedTour
              steps={tourSteps}
              open={tourOpen}
              onClose={handleCloseTour}
              onStepChange={handleTourStepChange}
            />
          </>
        )}
      </main>

      {/* Mobile Native-App Bottom Navigation Dock */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-2 py-2 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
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
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-extrabold transition ${
                  active
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Clean Sanitized Footer */}
      <footer className="no-print hidden border-t border-slate-200 bg-white py-4 md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs font-medium text-slate-600 sm:px-6">
          <span>
            ShopSense &mdash; Smart shelf triage &amp; hyperlocal promos for
            independent neighborhood shops.
          </span>
          <span className="font-semibold text-emerald-800">
            Instant WhatsApp &amp; In-Store Display Studio
          </span>
        </div>
      </footer>
    </div>
  );
}
