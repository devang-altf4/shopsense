import { z } from "zod";
import type { ShopType, TriageThresholds } from "./types";

export const SHOP_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const shopTypeSchema = z.enum(["grocery", "bakery", "pharmacy", "boutique"]);
export const promoLanguageSchema = z.enum(["english", "hinglish", "hindi"]);
export const samplePresetSchema = z.enum(["grocery", "bakery", "pharmacy"]);

export const triageThresholdsSchema = z.object({
  expiryWarningDays: z.coerce.number().int().min(1).max(180),
  stockoutLeadTimeDays: z.coerce.number().int().min(1).max(60),
  fastMoverMinDailySales: z.coerce.number().min(0.1).max(10000),
  deadStockDaysOfSupply: z.coerce.number().int().min(7).max(365),
  targetReorderCoverDays: z.coerce.number().int().min(2).max(120),
  minMarginFloorPercent: z.coerce.number().min(0).max(80),
});

export const shopProfileInputSchema = z.object({
  name: z.string().trim().min(2, "Shop name must be at least 2 characters").max(80),
  shopType: shopTypeSchema,
  locality: z.string().trim().min(2, "Locality must be at least 2 characters").max(100),
  whatsappNumber: z
    .string()
    .trim()
    .max(24)
    .regex(/^[0-9+\-\s()]*$/, "Use digits and standard phone symbols only")
    .default(""),
  pickupHours: z.string().trim().min(2).max(60).default("8:00 AM – 9:30 PM"),
  currencySymbol: z.string().trim().min(1).max(4).default("₹"),
  defaultLanguage: promoLanguageSchema.default("english"),
  thresholds: triageThresholdsSchema,
});

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const parts = value.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (year === undefined || month === undefined || day === undefined) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export const inventoryItemInputSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1, "SKU is required")
      .max(40)
      .regex(/^[a-zA-Z0-9._\-/ ]+$/, "SKU contains unsupported characters"),
    name: z.string().trim().min(2, "Item name is required").max(120),
    category: z.string().trim().min(1, "Category is required").max(60),
    quantity: z.coerce.number().finite().min(0, "Quantity cannot be negative").max(1_000_000),
    unit: z.string().trim().min(1).max(24).default("packs"),
    avgDailySales: z.coerce
      .number()
      .finite()
      .min(0, "Avg daily sales cannot be negative")
      .max(100_000),
    unitCost: z.coerce.number().finite().min(0, "Unit cost cannot be negative").max(1_000_000),
    sellingPrice: z.coerce
      .number()
      .finite()
      .positive("Selling price must be greater than 0")
      .max(1_000_000),
    expiryDate: z
      .union([z.string().trim(), z.null(), z.undefined()])
      .transform((val) => (val && val.length > 0 ? val : null))
      .refine((val) => val === null || isValidIsoCalendarDate(val), {
        message: "Expiry date must be a valid YYYY-MM-DD calendar date",
      }),
    supplierName: z.string().trim().max(80).default(""),
  })
  .refine((data) => data.sellingPrice >= data.unitCost * 0.1, {
    message: "Selling price looks unusually low compared to unit cost",
    path: ["sellingPrice"],
  });

export const inventoryItemPatchSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-zA-Z0-9._\-/ ]+$/)
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  quantity: z.coerce.number().finite().min(0).max(1_000_000).optional(),
  unit: z.string().trim().min(1).max(24).optional(),
  avgDailySales: z.coerce.number().finite().min(0).max(100_000).optional(),
  unitCost: z.coerce.number().finite().min(0).max(1_000_000).optional(),
  sellingPrice: z.coerce.number().finite().positive().max(1_000_000).optional(),
  expiryDate: z
    .union([z.string().trim(), z.null()])
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine((val) => val === null || isValidIsoCalendarDate(val), {
      message: "Expiry date must be YYYY-MM-DD",
    })
    .optional(),
  supplierName: z.string().trim().max(80).optional(),
});

export const bulkImportRequestSchema = z.object({
  items: z.array(inventoryItemInputSchema).min(1, "Provide at least 1 valid item").max(500),
  replaceExisting: z.boolean().default(false),
});

export const promoGenerateRequestSchema = z.object({
  itemIds: z
    .array(z.string().trim().min(1).max(64))
    .min(1, "Select at least 1 inventory item")
    .max(3, "Select up to 3 items per campaign"),
  mode: z.enum(["single", "bundle"]).default("single"),
  language: promoLanguageSchema.default("english"),
  discountPercent: z.coerce.number().min(5).max(80),
  validUntil: z
    .string()
    .trim()
    .refine(isValidIsoCalendarDate, "Valid-until date must be YYYY-MM-DD"),
  customHook: z.string().trim().max(160).optional().default(""),
});

export const generatedPromoResponseSchema = z.object({
  headline: z.string().trim().min(3).max(180),
  badgeText: z.string().trim().min(2).max(60),
  offerSummary: z.string().trim().min(5).max(360),
  whatsappBroadcast: z.string().trim().min(20).max(1800),
  whatsappStatus: z.string().trim().min(10).max(480),
  posterHeadline: z.string().trim().min(3).max(120),
  posterSubheadline: z.string().trim().min(5).max(200),
  posterCallout: z.string().trim().min(5).max(180),
  bundleRationale: z.string().trim().min(5).max(500),
  bestSendWindow: z.string().trim().min(3).max(120),
  suggestedDiscountPercent: z.coerce.number().min(5).max(80),
});

export const ledgerParseRequestSchema = z
  .object({
    rawText: z.string().trim().max(12_000).optional().default(""),
    imageBase64: z.string().max(5_500_000).optional(),
    imageMimeType: z
      .enum(["image/jpeg", "image/png", "image/webp"])
      .optional(),
  })
  .refine((data) => data.rawText.length >= 5 || Boolean(data.imageBase64), {
    message: "Paste daily stock notes (at least 5 characters) or upload a ledger photo",
  });

export const extractedLedgerResponseSchema = z.object({
  items: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(40),
        name: z.string().trim().min(2).max(120),
        category: z.string().trim().min(1).max(60),
        quantity: z.coerce.number().min(0).max(1_000_000),
        unit: z.string().trim().min(1).max(24).default("packs"),
        avgDailySales: z.coerce.number().min(0).max(100_000).default(1),
        unitCost: z.coerce.number().min(0).max(1_000_000),
        sellingPrice: z.coerce.number().positive().max(1_000_000),
        expiryDate: z
          .union([z.string().trim(), z.null()])
          .transform((val) => (val && isValidIsoCalendarDate(val) ? val : null)),
        supplierName: z.string().trim().max(80).default(""),
        confidenceNote: z.string().trim().max(140).default("Extracted from ledger"),
      }),
    )
    .min(1)
    .max(50),
});

export const DEFAULT_THRESHOLDS_BY_SHOP_TYPE: Record<ShopType, TriageThresholds> = {
  grocery: {
    expiryWarningDays: 10,
    stockoutLeadTimeDays: 4,
    fastMoverMinDailySales: 5,
    deadStockDaysOfSupply: 45,
    targetReorderCoverDays: 14,
    minMarginFloorPercent: 8,
  },
  bakery: {
    expiryWarningDays: 2,
    stockoutLeadTimeDays: 2,
    fastMoverMinDailySales: 6,
    deadStockDaysOfSupply: 14,
    targetReorderCoverDays: 5,
    minMarginFloorPercent: 12,
  },
  pharmacy: {
    expiryWarningDays: 30,
    stockoutLeadTimeDays: 5,
    fastMoverMinDailySales: 3,
    deadStockDaysOfSupply: 60,
    targetReorderCoverDays: 21,
    minMarginFloorPercent: 10,
  },
  boutique: {
    expiryWarningDays: 30,
    stockoutLeadTimeDays: 7,
    fastMoverMinDailySales: 2,
    deadStockDaysOfSupply: 60,
    targetReorderCoverDays: 21,
    minMarginFloorPercent: 15,
  },
};
