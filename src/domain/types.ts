export type ShopType = "grocery" | "bakery" | "pharmacy" | "boutique";

export type PromoLanguage = "english" | "hinglish" | "hindi";

export type TriageStatus =
  | "expiring_soon"
  | "stockout_risk"
  | "dead_stock"
  | "healthy";

export type UrgencyLevel = "critical" | "high" | "medium" | "low";

export interface TriageThresholds {
  /** Items expiring within this many days trigger an expiry clearance alert. */
  expiryWarningDays: number;
  /** Supplier reorder lead time in days; items below this supply runway trigger stockout alerts. */
  stockoutLeadTimeDays: number;
  /** Minimum avg daily sales to treat an item as fast-moving for stockout prioritization. */
  fastMoverMinDailySales: number;
  /** Items with days of supply above this value (or zero daily sales) are flagged as dead/excess stock. */
  deadStockDaysOfSupply: number;
  /** Target days of supply to cover when calculating recommended reorder quantity. */
  targetReorderCoverDays: number;
  /** Minimum acceptable gross margin percentage before warning on clearance discounts. */
  minMarginFloorPercent: number;
}

export interface ShopProfile {
  shopId: string;
  name: string;
  shopType: ShopType;
  locality: string;
  whatsappNumber: string;
  pickupHours: string;
  currencySymbol: string;
  defaultLanguage: PromoLanguage;
  thresholds: TriageThresholds;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  shopId: string;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  avgDailySales: number;
  unitCost: number;
  sellingPrice: number;
  /** ISO date YYYY-MM-DD or null for non-perishable goods (e.g. boutique apparel). */
  expiryDate: string | null;
  supplierName: string;
  updatedAt: string;
}

export type InventoryItemInput = Omit<InventoryItem, "id" | "shopId" | "updatedAt">;

export interface TriagedInventoryItem extends InventoryItem {
  status: TriageStatus;
  urgency: UrgencyLevel;
  /** Days until expiry relative to reference date; null if non-perishable. */
  daysToExpiry: number | null;
  /** Estimated days before stock runs out at current sales pace; null if avgDailySales === 0. */
  daysOfSupply: number | null;
  /** Units projected to remain unsold by expiry date (0 if not perishable or clearing in time). */
  excessUnitsBeforeExpiry: number;
  /** Working capital (at unit cost) exposed to expiry loss or dead-stock lockup. */
  capitalAtRisk: number;
  /** Retail value of current stock on hand. */
  retailValue: number;
  /** Recommended reorder units for stockout-risk items (0 otherwise). */
  recommendedReorderQty: number;
  /** Current gross margin percentage at full selling price. */
  grossMarginPercent: number;
  /** Recommended safe clearance discount percentage for expiring/dead stock. */
  suggestedDiscountPercent: number;
  /** Human-readable triage explanation derived strictly from item metrics. */
  reason: string;
  /** Priority score (higher = act sooner). */
  priorityScore: number;
}

export interface TriageSummary {
  totalSkus: number;
  totalUnits: number;
  totalRetailValue: number;
  expiringCount: number;
  stockoutRiskCount: number;
  deadStockCount: number;
  healthyCount: number;
  expiryCapitalAtRisk: number;
  deadStockCapitalTiedUp: number;
  reorderLineCount: number;
}

export interface MarginGuardrailResult {
  discountedPrice: number;
  effectiveMarginPercent: number;
  profitPerUnit: number;
  breachesCostFloor: boolean;
  breachesMinMarginFloor: boolean;
  maxZeroLossDiscountPercent: number;
  maxFloorSafeDiscountPercent: number;
}

export interface GeneratedPromoPayload {
  headline: string;
  badgeText: string;
  offerSummary: string;
  whatsappBroadcast: string;
  whatsappStatus: string;
  posterHeadline: string;
  posterSubheadline: string;
  posterCallout: string;
  bundleRationale: string;
  bestSendWindow: string;
  suggestedDiscountPercent: number;
}

export interface PromoCampaign {
  id: string;
  shopId: string;
  itemIds: string[];
  itemNames: string[];
  mode: "single" | "bundle";
  language: PromoLanguage;
  discountPercent: number;
  originalCombinedPrice: number;
  offerCombinedPrice: number;
  validUntil: string;
  promo: GeneratedPromoPayload;
  modelUsed: string;
  createdAt: string;
}

export interface ExtractedLedgerItem {
  sku: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  avgDailySales: number;
  unitCost: number;
  sellingPrice: number;
  expiryDate: string | null;
  supplierName: string;
  confidenceNote: string;
}

export type SamplePresetKey = "grocery" | "bakery" | "pharmacy";
