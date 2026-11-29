"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Compass,
  History,
  LayoutGrid,
  Megaphone,
  PlusCircle,
  QrCode,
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
const TOUR_SEEN_KEY = "shopsense_tour_seen_v2";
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

const PRESET_OPTIONS: Array<{
  key: SamplePresetKey;
  label: string;
  shortStore: string;
}> = [
  { key: "grocery", label: "Grocery", shortStore: "FreshBasket" },
  { key: "bakery", label: "Bakery", shortStore: "Hearth & Crumb" },
  { key: "pharmacy", label: "Pharmacy", shortStore: "Arogya Care" },
];

function BrandEmblem() {
  return (
    <div
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#1D1D1F] text-white shadow-xs"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="2" y="2" width="6" height="6" rx="2" fill="#2997FF" />
        <rect x="10" y="2" width="6" height="6" rx="2" fill="#FFFFFF" />
        <rect x="2" y="10" width="6" height="6" rx="2" fill="#FFFFFF" />
        <circle cx="13" cy="13" r="3" fill="#30D158" />
      </svg>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Preparing store dashboard"
      className="space-y-6"
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-80 animate-pulse rounded-[28px] bg-white p-6 shadow-xs ring-1 ring-black/[0.05] lg:col-span-4"
          >
            <div className="h-4 w-36 rounded-full bg-[#F2F2F7]" />
            <div className="mt-6 h-36 rounded-2xl bg-[#F5F5F7]" />
            <div className="mt-5 h-10 rounded-full bg-[#F2F2F7]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((c) => (
          <div
            key={c}
            className="h-64 animate-pulse rounded-[28px] bg-white p-5 shadow-xs ring-1 ring-black/[0.05]"
          >
            <div className="h-4 w-28 rounded-full bg-[#F2F2F7]" />
            <div className="mt-5 h-16 rounded-2xl bg-[#F5F5F7]" />
            <div className="mt-6 h-9 rounded-full bg-[#F2F2F7]" />
          </div>
        ))}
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

  // Full 8-step cross-tab interactive walkthrough guide
  const tourSteps: TourStep[] = useMemo(
    () => [
      {
        id: "switch-store",
        sectionLabel: "Store Switcher",
        targetSelector: '[data-tour="shop-switcher"]',
        title: "1. Explore Any Neighborhood Store",
        description:
          "Switch instantly between Grocery, Bakery, and Pharmacy demo stores. Each category applies tailored shelf-life rules (2-day fresh bakes vs. 30-day pharmacy windows).",
        tryHint:
          "Click Grocery, Bakery, or Pharmacy anytime to load a different live local store.",
        actionHint: "Switch store",
      },
      {
        id: "shelf-donut",
        sectionLabel: "Shelf Pulse",
        targetSelector: '[data-tour="donut-card"]',
        title: "2. Read Your Live Shelf Health Ring",
        description:
          "Your color-coded ring tracks every shelf item at a glance: Red = Expiring Soon, Orange = Low Stock, Purple = Slow Movers, Green = Healthy.",
        tryHint:
          "Tap any of the 4 breakdown tiles underneath the ring to filter your products.",
        actionHint: "Tap tiles to filter",
      },
      {
        id: "capital-exposure",
        sectionLabel: "Working Capital",
        targetSelector: '[data-tour="exposure-card"]',
        title: "3. Spot Money at Risk & Restock Fast",
        description:
          "Compare rupees exposed to spoilage versus cash locked in slow shelves. For fast-moving items running low, export an exact supplier reorder list in 1 click.",
        tryHint:
          "Click Reorder CSV or WhatsApp at the bottom of this card to send restock orders.",
        actionHint: "Export restocks",
      },
      {
        id: "hero-spotlight",
        sectionLabel: "Priority Action",
        targetSelector: '[data-tour="spotlight-card"]',
        title: "4. Act First on Today's Highest-Risk Item",
        description:
          "ShopSense surfaces your #1 urgent batch about to expire, calculates the optimal markdown price, and estimates how much cash you recover instead of writing off.",
        tryHint:
          "Click Launch Flash Promo to immediately build a WhatsApp & poster campaign for it.",
        actionHint: "Launch promo",
      },
      {
        id: "floor-cards",
        sectionLabel: "Floor Ledger",
        targetSelector: '[data-tour="first-product-card"]',
        title: "5. Live Product Cards & Counter Steppers",
        description:
          "Each card shows MRP vs. Suggested Offer, a live urgency progress bar, and tactile - / + stock buttons that update shelf alerts instantaneously.",
        tryHint:
          "Tap + or - as items sell on your counter, or tap Promo Studio → to promote any SKU.",
        actionHint: "Adjust or promote",
      },
      {
        id: "promo-studio",
        sectionLabel: "Promo Studio",
        targetSelector: '[data-tour="promo-controls"]',
        title: "6. Margin-Safe Promos & Smart Combos",
        description:
          "Pick 1 item or pair a slow-mover with a bestseller using Auto-Pair Smart Combo. Slide the discount while the live Margin Guardrail protects your unit profit, pick English/Hinglish/Hindi, and generate!",
        tryHint:
          "Slide the discount bar and hit Generate Promo to get WhatsApp copy + a printable A4 standee.",
        actionHint: "Generate AI deal",
      },
      {
        id: "add-stock",
        sectionLabel: "Add Stock",
        targetSelector: '[data-tour="ingest-panel"]',
        title: "7. Digitize Paper Notes, Photos, or CSVs",
        description:
          "No POS required! Paste rough daily register notes, attach a photo of a handwritten stock sheet, import an Excel/Sheets CSV, or log a single item manually.",
        tryHint:
          "Click Fill Sample Note → Scan & Extract Stock to watch AI structure raw merchant notes.",
        actionHint: "Scan or upload",
      },
      {
        id: "store-rules",
        sectionLabel: "Personalize",
        targetSelector: '[data-tour="settings-btn"]',
        title: "8. Customize Alert Rules & Replay Guide",
        description:
          "Set your own shop name, neighborhood, WhatsApp number, expiry lead days, and minimum profit margin here. All generated campaigns stay saved under Saved.",
        tryHint:
          "Click the gear icon anytime to tune thresholds — or click the compass icon to replay this guide.",
        actionHint: "Store settings",
      },
    ],
    [],
  );

  const handleTourStepChange = useCallback((stepId: string) => {
    if (
      stepId === "switch-store" ||
      stepId === "shelf-donut" ||
      stepId === "capital-exposure" ||
      stepId === "hero-spotlight" ||
      stepId === "floor-cards" ||
      stepId === "store-rules"
    ) {
      setActiveTab("triage");
      setStatusFilter("all");
    } else if (stepId === "promo-studio") {
      setActiveTab("promo");
    } else if (stepId === "add-stock") {
      setActiveTab("ingest");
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

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    mobileLabel: string;
    icon: typeof LayoutGrid;
  }> = [
    {
      id: "triage",
      label: "Shelf Pulse",
      mobileLabel: "Pulse",
      icon: LayoutGrid,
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
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] pb-24 lg:pb-8">
      {/* Apple Frosted Floating Pill Header */}
      <header className="no-print sticky top-0 z-40 px-3 pt-3 sm:px-5">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-3 rounded-full bg-white/85 px-4 shadow-[0_2px_16px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06] backdrop-blur-2xl sm:px-5">
          {/* Brand */}
          <div className="flex shrink-0 items-center gap-2.5">
            <BrandEmblem />
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-[#1D1D1F]">
                ShopSense
              </span>
              <span className="hidden rounded-full bg-[#F2F2F7] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] sm:inline-block">
                Retail AI
              </span>
            </div>
          </div>

          {/* Centered Store Switcher (Desktop xl+) */}
          <div
            data-tour="shop-switcher"
            role="group"
            aria-label="Switch sample local store"
            className="hidden items-center gap-1 rounded-full bg-[#F2F2F7] p-1 xl:flex"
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
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition",
                    active
                      ? "bg-white text-[#1D1D1F] shadow-xs"
                      : "text-[#6E6E73] hover:text-[#1D1D1F]",
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#34C759]"
                    />
                  )}
                  <span>
                    {seedingPreset === preset.key ? "..." : preset.shortStore}
                  </span>
                  <span className="text-[11px] font-normal text-[#8E8E93]">
                    ({preset.label})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Primary Pill Navigation (Desktop lg+) */}
          <nav
            aria-label="Primary workspace sections"
            className="hidden rounded-full bg-[#F2F2F7] p-1 lg:flex"
          >
            <div
              role="tablist"
              aria-label="ShopSense sections"
              className="flex items-center gap-0.5"
            >
              {tabs.map((tab, index) => {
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
                      "rounded-full px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap",
                      selected
                        ? "bg-[#1D1D1F] text-white shadow-xs"
                        : "text-[#6E6E73] hover:text-[#1D1D1F]",
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right Quick Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("ingest")}
              className="hidden h-10 items-center gap-1.5 rounded-full bg-[#0071E3] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0077ED] sm:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+ Scan Stock</span>
            </button>

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              aria-label="Open full guided walkthrough"
              title="Guided Walkthrough"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#0071E3] transition hover:bg-[#EBF4FF]"
            >
              <Compass className="h-5 w-5" aria-hidden="true" />
            </button>

            {shop && (
              <button
                type="button"
                data-tour="settings-btn"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open store settings"
                title="Store Settings"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#6E6E73] transition hover:bg-[#F2F2F7] hover:text-[#1D1D1F]"
              >
                <Settings className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Tablet & Mobile Store Switcher Pill (< xl) */}
        <div className="mx-auto mt-2.5 max-w-md xl:hidden">
          <div
            data-tour="shop-switcher"
            role="group"
            aria-label="Switch sample local store"
            className="grid grid-cols-3 gap-1 rounded-full bg-[#E5E5EA]/90 p-1 backdrop-blur-md"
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
                    "rounded-full py-1.5 text-xs font-semibold transition",
                    active
                      ? "bg-white text-[#1D1D1F] shadow-xs"
                      : "text-[#6E6E73]",
                  )}
                >
                  {seedingPreset === preset.key ? "..." : preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 sm:px-6 lg:px-8"
      >
        {shop && (
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34C759] opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#34C759]" />
              </span>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1D1D1F]">
                {activeTab === "triage"
                  ? "Live Shelf Pulse"
                  : activeTab === "promo"
                    ? "Hyperlocal Promo Studio"
                    : activeTab === "ingest"
                      ? "Add & Scan Stock"
                      : "Saved Neighborhood Deals"}
              </h1>
              <span className="hidden h-1 w-1 rounded-full bg-[#C7C7CC] sm:inline-block" />
              <span className="text-xs font-medium text-[#6E6E73]">
                {shop.name} &bull; {shop.locality}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF4FF] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] transition hover:bg-[#DCEBFF]"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              8-Step Guide
            </button>
          </div>
        )}

        <div
          role="status"
          aria-live="polite"
          className={
            statusMessage
              ? "no-print mb-5 flex items-center justify-between rounded-2xl bg-[#E8F8EE] px-4 py-3 text-xs font-semibold text-[#1B7A37] ring-1 ring-[#34C759]/30"
              : "sr-only"
          }
        >
          <span>{statusMessage}</span>
          {statusMessage && (
            <button
              type="button"
              onClick={() => setStatusMessage("")}
              className="ml-4 underline"
            >
              Dismiss
            </button>
          )}
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="no-print mb-5 flex items-center justify-between rounded-2xl bg-[#FFE5E5] px-4 py-3 text-xs font-semibold text-[#C4121A]"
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
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {activeTab === "triage" && (
                <div
                  id="panel-triage"
                  role="tabpanel"
                  aria-labelledby="tab-triage"
                >
                  <div className="no-print">
                    <SummaryStrip
                      summary={summary}
                      currencySymbol={shop.currencySymbol}
                      shop={shop}
                      items={items}
                      activeFilter={statusFilter}
                      onSelectFilter={setStatusFilter}
                      onLaunchSpotlightPromo={handlePromoteItem}
                      onNotify={notify}
                    />
                  </div>

                  <TriageQueue
                    shop={shop}
                    items={items}
                    statusFilter={statusFilter}
                    onStatusFilterChange={setStatusFilter}
                    onPromoteItem={handlePromoteItem}
                    onUpdateQuantity={handleUpdateQuantity}
                    onDeleteItem={handleDeleteItem}
                    onNotify={notify}
                    latestCampaign={activeCampaign}
                    onOpenPromoStudio={() => setActiveTab("promo")}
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

            {/* Mounted outside keyed tab container so cross-tab walkthrough & modal never remount */}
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

      {/* Apple Frosted Floating Mobile Bottom Pill Dock (< lg) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-md rounded-full bg-white/90 p-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.08] backdrop-blur-2xl lg:hidden"
      >
        <div className="grid grid-cols-4 gap-1">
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
                  "flex flex-col items-center justify-center gap-0.5 rounded-full py-2 text-[11px] font-semibold transition",
                  active
                    ? "bg-[#1D1D1F] text-white shadow-xs"
                    : "text-[#6E6E73] hover:bg-[#F2F2F7]",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Clean Minimal Footer */}
      <footer className="no-print mt-12 hidden border-t border-black/[0.06] bg-white/60 py-5 lg:block">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between px-8 text-xs text-[#6E6E73]">
          <span className="font-display font-bold text-[#1D1D1F]">
            ShopSense{" "}
            <span className="font-sans font-normal text-[#6E6E73]">
              &middot; Neighborhood Retail Shelf Triage &amp; Local Promo Studio
            </span>
          </span>
          <span>Designed for independent local merchants</span>
        </div>
      </footer>
    </div>
  );
}
