import type { PromoCampaign, ShopProfile, TriagedInventoryItem } from "@/domain/types";

export function formatMoney(amount: number, currencySymbol: string = "₹"): string {
  const formatted = Number.isFinite(amount)
    ? amount.toLocaleString("en-IN", {
        minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })
    : "0";
  return `${currencySymbol}${formatted}`;
}

export function formatShortDate(isoDate: string | null): string {
  if (!isoDate) return "Non-perishable";
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function buildWhatsAppShareUrl(message: string, phoneNumber?: string): string {
  const encoded = encodeURIComponent(message);
  const digitsOnly = (phoneNumber ?? "").replace(/\D/g, "");
  if (digitsOnly.length >= 10) {
    return `https://wa.me/${digitsOnly}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function buildReorderWhatsAppText(
  shop: ShopProfile,
  items: readonly TriagedInventoryItem[],
): string {
  const reorderItems = items.filter(
    (item) => item.status === "stockout_risk" && item.recommendedReorderQty > 0,
  );
  if (reorderItems.length === 0) return "";

  const lines = [
    `*Restock Order — ${shop.name}* (${shop.locality})`,
    "",
    ...reorderItems.map(
      (item, index) =>
        `${index + 1}. ${item.name} (${item.sku}) — Order *${item.recommendedReorderQty} ${item.unit}* (In stock: ${item.quantity}, ~${item.avgDailySales}/day) | Supplier: ${item.supplierName || "Primary"}`,
    ),
    "",
    `Please confirm delivery ETA. Contact: ${shop.whatsappNumber || shop.name}`,
  ];
  return lines.join("\n");
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders a crisp high-contrast printable SVG poster (A4 aspect) for download or PNG export.
 */
export function buildPosterSvgMarkup(
  campaign: PromoCampaign,
  shop: ShopProfile,
): string {
  const headlineLines = wrapTextLines(campaign.promo.posterHeadline.toUpperCase(), 20, 2);
  const subLines = wrapTextLines(campaign.promo.posterSubheadline, 38, 2);
  const itemsLabel = wrapTextLines(campaign.itemNames.join(" + "), 36, 2);
  const calloutLines = wrapTextLines(campaign.promo.posterCallout, 40, 2);

  const originalStr = formatMoney(campaign.originalCombinedPrice, shop.currencySymbol);
  const offerStr = formatMoney(campaign.offerCombinedPrice, shop.currencySymbol);
  const savingsStr = formatMoney(
    Math.max(0, campaign.originalCombinedPrice - campaign.offerCombinedPrice),
    shop.currencySymbol,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1188" viewBox="0 0 840 1188">
  <rect width="840" height="1188" fill="#FFFDF7"/>
  <rect x="28" y="28" width="784" height="1132" rx="28" fill="#FFFFFF" stroke="#0F172A" stroke-width="6"/>
  <rect x="28" y="28" width="784" height="220" rx="28" fill="#0F172A"/>
  <rect x="28" y="190" width="784" height="58" fill="#0F172A"/>
  <rect x="72" y="66" width="320" height="44" rx="22" fill="#F59E0B"/>
  <text x="232" y="96" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="800" fill="#0F172A" text-anchor="middle">${escapeXml(campaign.promo.badgeText.toUpperCase())}</text>
  <text x="72" y="168" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="36" font-weight="800" fill="#FFFFFF">${escapeXml(shop.name)}</text>
  <text x="72" y="210" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="500" fill="#CBD5E1">${escapeXml(shop.locality)} • ${escapeXml(shop.pickupHours)}</text>

  ${headlineLines
    .map(
      (line, idx) =>
        `<text x="420" y="${348 + idx * 72}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="60" font-weight="900" fill="#0F172A" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}

  ${subLines
    .map(
      (line, idx) =>
        `<text x="420" y="${472 + idx * 38}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="26" font-weight="600" fill="#334155" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}

  <rect x="72" y="554" width="696" height="270" rx="24" fill="#ECFDF5" stroke="#059669" stroke-width="4"/>
  <text x="420" y="608" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="24" font-weight="700" fill="#065F46" text-anchor="middle">SAVE ${campaign.discountPercent}% (${escapeXml(savingsStr)} OFF)</text>
  <text x="420" y="718" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="108" font-weight="900" fill="#047857" text-anchor="middle">${escapeXml(offerStr)}</text>
  <text x="420" y="782" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="34" font-weight="600" fill="#475569" text-anchor="middle" text-decoration="line-through">MRP ${escapeXml(originalStr)}</text>

  <text x="420" y="886" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#64748B" text-anchor="middle">${campaign.mode === "bundle" ? "NEIGHBORHOOD COMBO PACK" : "FEATURED IN-STORE OFFER"}</text>
  ${itemsLabel
    .map(
      (line, idx) =>
        `<text x="420" y="${928 + idx * 36}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="30" font-weight="800" fill="#0F172A" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}

  <rect x="72" y="998" width="696" height="122" rx="18" fill="#FEF3C7" stroke="#D97706" stroke-width="3"/>
  ${calloutLines
    .map(
      (line, idx) =>
        `<text x="420" y="${1044 + idx * 32}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="23" font-weight="700" fill="#78350F" text-anchor="middle">${escapeXml(line)}</text>`,
    )
    .join("\n  ")}
  <text x="420" y="1104" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="20" font-weight="700" fill="#92400E" text-anchor="middle">Valid until ${escapeXml(formatShortDate(campaign.validUntil))} • WhatsApp: ${escapeXml(shop.whatsappNumber || "Ask at Counter")}</text>
</svg>`;
}
