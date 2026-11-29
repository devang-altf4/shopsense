import type {
  InventoryItem,
  MarginGuardrailResult,
  TriageStatus,
  TriageSummary,
  TriageThresholds,
  TriagedInventoryItem,
  UrgencyLevel,
} from "./types";

const MS_PER_DAY = 86_400_000;

/**
 * Returns today's date as YYYY-MM-DD in UTC so triage math is deterministic across servers.
 */
export function getIsoDateString(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Computes integer calendar day difference between an ISO date (YYYY-MM-DD) and reference ISO date.
 */
export function calculateDaysDifference(targetIsoDate: string, referenceIsoDate: string): number {
  const [ty, tm, td] = targetIsoDate.split("-").map(Number);
  const [ry, rm, rd] = referenceIsoDate.split("-").map(Number);
  if (
    ty === undefined ||
    tm === undefined ||
    td === undefined ||
    ry === undefined ||
    rm === undefined ||
    rd === undefined
  ) {
    return 0;
  }
  const targetMs = Date.UTC(ty, tm - 1, td);
  const refMs = Date.UTC(ry, rm - 1, rd);
  return Math.round((targetMs - refMs) / MS_PER_DAY);
}

/**
 * Rounds currency and metric values cleanly to 2 decimal places.
 */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Computes transparent margin guardrail metrics for a proposed discount percentage.
 */
export function evaluateMarginGuardrail(
  unitCost: number,
  sellingPrice: number,
  discountPercent: number,
  minMarginFloorPercent: number,
): MarginGuardrailResult {
  const safeSellingPrice = Math.max(sellingPrice, 0.01);
  const clampedDiscount = Math.min(Math.max(discountPercent, 0), 95);
  const discountedPrice = round2(safeSellingPrice * (1 - clampedDiscount / 100));
  const profitPerUnit = round2(discountedPrice - unitCost);
  const effectiveMarginPercent =
    discountedPrice > 0 ? round2((profitPerUnit / discountedPrice) * 100) : -100;

  const maxZeroLossDiscountPercent =
    safeSellingPrice > unitCost
      ? Math.max(0, Math.floor(((safeSellingPrice - unitCost) / safeSellingPrice) * 100))
      : 0;

  const floorPrice =
    minMarginFloorPercent < 100
      ? unitCost / (1 - minMarginFloorPercent / 100)
      : safeSellingPrice;
  const maxFloorSafeDiscountPercent =
    safeSellingPrice > floorPrice
      ? Math.max(0, Math.floor(((safeSellingPrice - floorPrice) / safeSellingPrice) * 100))
      : 0;

  return {
    discountedPrice,
    effectiveMarginPercent,
    profitPerUnit,
    breachesCostFloor: discountedPrice < unitCost,
    breachesMinMarginFloor: effectiveMarginPercent < minMarginFloorPercent,
    maxZeroLossDiscountPercent,
    maxFloorSafeDiscountPercent,
  };
}

/**
 * Suggests a realistic clearance discount based on urgency and margin headroom.
 */
function suggestClearanceDiscount(
  status: TriageStatus,
  daysToExpiry: number | null,
  unitCost: number,
  sellingPrice: number,
  minMarginFloorPercent: number,
): number {
  if (status !== "expiring_soon" && status !== "dead_stock") {
    return 0;
  }

  const guardrail = evaluateMarginGuardrail(
    unitCost,
    sellingPrice,
    0,
    minMarginFloorPercent,
  );

  let target = 15;
  if (status === "expiring_soon") {
    if (daysToExpiry !== null && daysToExpiry <= 1) {
      target = 40;
    } else if (daysToExpiry !== null && daysToExpiry <= 3) {
      target = 30;
    } else {
      target = 20;
    }
  } else {
    target = 15;
  }

  // For urgent near-expiry goods (<= 2 days), cap at zero-loss ceiling or 45% to recover cashflow.
  if (status === "expiring_soon" && daysToExpiry !== null && daysToExpiry <= 2) {
    const ceiling = Math.max(guardrail.maxZeroLossDiscountPercent, 25);
    return Math.min(Math.max(10, target), Math.min(ceiling, 50));
  }

  // Otherwise try to respect the margin floor when sufficient margin exists.
  if (guardrail.maxFloorSafeDiscountPercent >= 10) {
    return Math.min(target, guardrail.maxFloorSafeDiscountPercent);
  }
  return Math.min(target, Math.max(10, guardrail.maxZeroLossDiscountPercent));
}

/**
 * Evaluates a single inventory item against merchant-configured thresholds.
 */
export function triageInventoryItem(
  item: InventoryItem,
  thresholds: TriageThresholds,
  referenceIsoDate: string = getIsoDateString(),
): TriagedInventoryItem {
  const daysToExpiry = item.expiryDate
    ? calculateDaysDifference(item.expiryDate, referenceIsoDate)
    : null;

  const daysOfSupply =
    item.avgDailySales > 0 ? round2(item.quantity / item.avgDailySales) : null;

  const retailValue = round2(item.quantity * item.sellingPrice);
  const grossMarginPercent =
    item.sellingPrice > 0
      ? round2(((item.sellingPrice - item.unitCost) / item.sellingPrice) * 100)
      : 0;

  let excessUnitsBeforeExpiry = 0;
  if (daysToExpiry !== null && item.quantity > 0) {
    if (daysToExpiry <= 0) {
      excessUnitsBeforeExpiry = item.quantity;
    } else {
      const projectedSellThrough = Math.floor(item.avgDailySales * daysToExpiry);
      excessUnitsBeforeExpiry = Math.max(0, item.quantity - projectedSellThrough);
    }
  }

  // Classification priority:
  // 1. Expiring Soon (with stock on hand) — highest risk of total write-off
  // 2. Stockout Risk — fast-mover running below reorder lead time
  // 3. Dead / Excess Stock — slow or stagnant stock tying up capital
  // 4. Healthy
  let status: TriageStatus = "healthy";
  let urgency: UrgencyLevel = "low";
  let capitalAtRisk = 0;
  let recommendedReorderQty = 0;
  let reason = "Stock velocity and expiry window are balanced.";
  let priorityScore = 10;

  const isExpiringWithinWindow =
    daysToExpiry !== null &&
    item.quantity > 0 &&
    daysToExpiry <= thresholds.expiryWarningDays;

  const willNotClearBeforeExpiry =
    daysToExpiry !== null &&
    item.quantity > 0 &&
    daysToExpiry <= thresholds.expiryWarningDays * 2 &&
    excessUnitsBeforeExpiry > 0;

  const isFastMoverStockout =
    item.avgDailySales >= thresholds.fastMoverMinDailySales &&
    daysOfSupply !== null &&
    daysOfSupply <= thresholds.stockoutLeadTimeDays;

  const isOutOfStockActiveItem = item.quantity === 0 && item.avgDailySales > 0;

  const isDeadOrExcessStock =
    item.quantity > 0 &&
    (daysOfSupply === null || daysOfSupply >= thresholds.deadStockDaysOfSupply);

  if (isExpiringWithinWindow || willNotClearBeforeExpiry) {
    status = "expiring_soon";
    const unitsAtRisk = Math.max(
      excessUnitsBeforeExpiry,
      daysToExpiry !== null && daysToExpiry <= 2 ? item.quantity : excessUnitsBeforeExpiry,
    );
    const effectiveRiskUnits = unitsAtRisk > 0 ? unitsAtRisk : item.quantity;
    capitalAtRisk = round2(effectiveRiskUnits * item.unitCost);

    if (daysToExpiry !== null && daysToExpiry <= 0) {
      urgency = "critical";
      reason = `Expired or expires today (${item.quantity} ${item.unit} left). Pull from shelf or clear immediately.`;
      priorityScore = 1_000_000 + Math.min(capitalAtRisk, 99_999);
    } else if (daysToExpiry !== null && daysToExpiry <= 3) {
      urgency = "critical";
      reason = `Expires in ${daysToExpiry} day${daysToExpiry === 1 ? "" : "s"} with ~${effectiveRiskUnits} ${item.unit} unlikely to sell at normal pace.`;
      priorityScore = 900_000 + Math.min(capitalAtRisk, 99_999);
    } else {
      urgency = "high";
      reason = `Expires in ${daysToExpiry} days; current pace (${item.avgDailySales}/day) leaves ~${effectiveRiskUnits} ${item.unit} at risk.`;
      priorityScore = 600_000 + Math.min(capitalAtRisk, 99_999);
    }
  } else if (isOutOfStockActiveItem || isFastMoverStockout) {
    status = "stockout_risk";
    const targetUnits = Math.ceil(item.avgDailySales * thresholds.targetReorderCoverDays);
    recommendedReorderQty = Math.max(1, targetUnits - item.quantity);
    const missedSalesDays = Math.max(
      1,
      thresholds.stockoutLeadTimeDays - (daysOfSupply ?? 0),
    );
    capitalAtRisk = round2(
      missedSalesDays * item.avgDailySales * Math.max(item.sellingPrice - item.unitCost, 0),
    );

    if (item.quantity === 0 || (daysOfSupply !== null && daysOfSupply <= 1.5)) {
      urgency = "critical";
      reason =
        item.quantity === 0
          ? `Out of stock! Averages ${item.avgDailySales} ${item.unit}/day. Reorder ${recommendedReorderQty} ${item.unit}.`
          : `Only ${daysOfSupply} days of supply left (${item.avgDailySales}/day). Reorder ${recommendedReorderQty} ${item.unit} immediately.`;
      priorityScore = 800_000 + Math.min(capitalAtRisk, 99_999);
    } else {
      urgency = "high";
      reason = `Fast-mover with ${daysOfSupply} days of supply (lead time ${thresholds.stockoutLeadTimeDays}d). Reorder ${recommendedReorderQty} ${item.unit}.`;
      priorityScore = 500_000 + Math.min(capitalAtRisk, 99_999);
    }
  } else if (isDeadOrExcessStock) {
    status = "dead_stock";
    urgency = daysOfSupply === null || daysOfSupply >= thresholds.deadStockDaysOfSupply * 2 ? "high" : "medium";
    capitalAtRisk = round2(item.quantity * item.unitCost);
    reason =
      daysOfSupply === null
        ? `Zero recorded daily sales with ${item.quantity} ${item.unit} sitting on shelves. Bundle or promote to free cash.`
        : `${daysOfSupply} days of supply on hand (threshold ${thresholds.deadStockDaysOfSupply}d). Promote or bundle to unlock working capital.`;
    priorityScore = 200_000 + Math.min(capitalAtRisk, 99_999);
  }

  const suggestedDiscountPercent = suggestClearanceDiscount(
    status,
    daysToExpiry,
    item.unitCost,
    item.sellingPrice,
    thresholds.minMarginFloorPercent,
  );

  return {
    ...item,
    status,
    urgency,
    daysToExpiry,
    daysOfSupply,
    excessUnitsBeforeExpiry,
    capitalAtRisk,
    retailValue,
    recommendedReorderQty,
    grossMarginPercent,
    suggestedDiscountPercent,
    reason,
    priorityScore: round2(priorityScore),
  };
}

/**
 * Single-pass O(n) stock triage and aggregate summary computation.
 */
export function runStockTriage(
  items: readonly InventoryItem[],
  thresholds: TriageThresholds,
  referenceIsoDate: string = getIsoDateString(),
): { triaged: TriagedInventoryItem[]; summary: TriageSummary } {
  const triaged: TriagedInventoryItem[] = new Array(items.length);

  let totalUnits = 0;
  let totalRetailValue = 0;
  let expiringCount = 0;
  let stockoutRiskCount = 0;
  let deadStockCount = 0;
  let healthyCount = 0;
  let expiryCapitalAtRisk = 0;
  let deadStockCapitalTiedUp = 0;
  let reorderLineCount = 0;

  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    if (!raw) continue;
    const evaluated = triageInventoryItem(raw, thresholds, referenceIsoDate);
    triaged[i] = evaluated;

    totalUnits += evaluated.quantity;
    totalRetailValue += evaluated.retailValue;

    if (evaluated.status === "expiring_soon") {
      expiringCount++;
      expiryCapitalAtRisk += evaluated.capitalAtRisk;
    } else if (evaluated.status === "stockout_risk") {
      stockoutRiskCount++;
      if (evaluated.recommendedReorderQty > 0) {
        reorderLineCount++;
      }
    } else if (evaluated.status === "dead_stock") {
      deadStockCount++;
      deadStockCapitalTiedUp += evaluated.capitalAtRisk;
    } else {
      healthyCount++;
    }
  }

  triaged.sort((a, b) => b.priorityScore - a.priorityScore);

  return {
    triaged,
    summary: {
      totalSkus: items.length,
      totalUnits: round2(totalUnits),
      totalRetailValue: round2(totalRetailValue),
      expiringCount,
      stockoutRiskCount,
      deadStockCount,
      healthyCount,
      expiryCapitalAtRisk: round2(expiryCapitalAtRisk),
      deadStockCapitalTiedUp: round2(deadStockCapitalTiedUp),
      reorderLineCount,
    },
  };
}
