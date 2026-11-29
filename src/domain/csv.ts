import { inventoryItemInputSchema } from "./schemas";
import type { InventoryItemInput, TriagedInventoryItem } from "./types";

export const MAX_CSV_BYTES = 1_000_000; // 1 MB safety cap
export const MAX_CSV_ROWS = 500;

/**
 * Neutralizes spreadsheet formula injection characters (=, +, -, @, tab, CR)
 * on both import and export to keep merchant CSVs safe in Excel/Sheets.
 */
export function neutralizeCsvCell(value: string): string {
  const trimmed = value.replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

/**
 * Escapes an RFC-4180 CSV cell after neutralizing formula injection.
 */
export function escapeCsvField(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = neutralizeCsvCell(raw);
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Minimal RFC-4180 compliant CSV line tokenizer supporting quoted commas and escaped quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const normalized = csvText.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

const HEADER_ALIASES: Record<string, keyof InventoryItemInput> = {
  sku: "sku",
  code: "sku",
  itemcode: "sku",
  productcode: "sku",
  name: "name",
  item: "name",
  itemname: "name",
  product: "name",
  productname: "name",
  category: "category",
  dept: "category",
  department: "category",
  quantity: "quantity",
  qty: "quantity",
  stock: "quantity",
  onhand: "quantity",
  unit: "unit",
  uom: "unit",
  avgdailysales: "avgDailySales",
  dailysales: "avgDailySales",
  salesperday: "avgDailySales",
  velocity: "avgDailySales",
  unitcost: "unitCost",
  cost: "unitCost",
  costprice: "unitCost",
  purchaseprice: "unitCost",
  sellingprice: "sellingPrice",
  price: "sellingPrice",
  mrp: "sellingPrice",
  retailprice: "sellingPrice",
  expirydate: "expiryDate",
  expiry: "expiryDate",
  bestbefore: "expiryDate",
  expdate: "expiryDate",
  suppliername: "supplierName",
  supplier: "supplierName",
  vendor: "supplierName",
  distributor: "supplierName",
};

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function stripLeadingDangerousFormula(value: string): string {
  return value.replace(/^[=+\-@\t\r]+/, "").trim();
}

export interface CsvParseResult {
  items: InventoryItemInput[];
  errors: Array<{ rowNumber: number; message: string }>;
}

/**
 * Parses and Zod-validates merchant inventory CSV text into sanitized InventoryItemInput records.
 */
export function parseInventoryCsv(csvText: string): CsvParseResult {
  if (new TextEncoder().encode(csvText).byteLength > MAX_CSV_BYTES) {
    return {
      items: [],
      errors: [{ rowNumber: 1, message: "CSV exceeds maximum size limit of 1 MB." }],
    };
  }

  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message: "CSV must contain a header row and at least one inventory row.",
        },
      ],
    };
  }

  const dataRowCount = rows.length - 1;
  if (dataRowCount > MAX_CSV_ROWS) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message: `CSV has ${dataRowCount} rows, exceeding the ${MAX_CSV_ROWS}-row limit.`,
        },
      ],
    };
  }

  const headerRow = rows[0] ?? [];
  const columnMap = new Map<number, keyof InventoryItemInput>();
  headerRow.forEach((rawHeader, index) => {
    const mapped = HEADER_ALIASES[normalizeHeader(rawHeader)];
    if (mapped) {
      columnMap.set(index, mapped);
    }
  });

  if (!Array.from(columnMap.values()).includes("name")) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message:
            "Missing required column header (expected at least 'name', 'quantity', 'unit_cost', 'selling_price').",
        },
      ],
    };
  }

  const items: InventoryItemInput[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let rowIdx = 1; rowIdx < rows.length; rowIdx++) {
    const cells = rows[rowIdx] ?? [];
    const record: Record<string, string> = {};

    columnMap.forEach((fieldKey, colIdx) => {
      const cellValue = cells[colIdx] ?? "";
      record[fieldKey] =
        fieldKey === "name" ||
        fieldKey === "category" ||
        fieldKey === "supplierName" ||
        fieldKey === "unit" ||
        fieldKey === "sku"
          ? stripLeadingDangerousFormula(cellValue)
          : cellValue.trim();
    });

    const skuFallback =
      record.sku && record.sku.length > 0
        ? record.sku
        : `SKU-${String(rowIdx).padStart(3, "0")}`;

    const candidate = {
      sku: skuFallback,
      name: record.name ?? "",
      category: record.category && record.category.length > 0 ? record.category : "General",
      quantity: record.quantity ?? "0",
      unit: record.unit && record.unit.length > 0 ? record.unit : "packs",
      avgDailySales: record.avgDailySales && record.avgDailySales.length > 0 ? record.avgDailySales : "0",
      unitCost: record.unitCost ?? "0",
      sellingPrice: record.sellingPrice ?? "0",
      expiryDate:
        record.expiryDate && record.expiryDate.toLowerCase() !== "none" && record.expiryDate !== "-"
          ? record.expiryDate
          : null,
      supplierName: record.supplierName ?? "",
    };

    const parsed = inventoryItemInputSchema.safeParse(candidate);
    if (parsed.success) {
      items.push(parsed.data);
    } else {
      const detail = parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "row"}: ${issue.message}`)
        .join("; ");
      errors.push({ rowNumber: rowIdx + 1, message: detail });
    }
  }

  return { items, errors };
}

/**
 * Generates an RFC-4180 formula-safe CSV of stockout-risk items for supplier reordering.
 */
export function buildReorderCsv(triagedItems: readonly TriagedInventoryItem[]): string {
  const headers = [
    "SKU",
    "Item Name",
    "Category",
    "Current Qty",
    "Unit",
    "Avg Daily Sales",
    "Days of Supply",
    "Recommended Reorder Qty",
    "Unit Cost",
    "Estimated Order Cost",
    "Supplier",
  ];

  const reorderRows = triagedItems
    .filter((item) => item.status === "stockout_risk" && item.recommendedReorderQty > 0)
    .map((item) =>
      [
        item.sku,
        item.name,
        item.category,
        item.quantity,
        item.unit,
        item.avgDailySales,
        item.daysOfSupply ?? 0,
        item.recommendedReorderQty,
        item.unitCost,
        Math.round(item.recommendedReorderQty * item.unitCost * 100) / 100,
        item.supplierName || "Primary Distributor",
      ]
        .map(escapeCsvField)
        .join(","),
    );

  return [headers.map(escapeCsvField).join(","), ...reorderRows].join("\n");
}

/**
 * Generates a downloadable CSV template for merchants.
 */
export function buildInventoryTemplateCsv(referenceDateIso: string): string {
  const [y, m, d] = referenceDateIso.split("-").map(Number);
  const base = Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  const addDays = (days: number) => {
    const dt = new Date(base + days * 86_400_000);
    return dt.toISOString().slice(0, 10);
  };

  const rows = [
    [
      "sku",
      "name",
      "category",
      "quantity",
      "unit",
      "avg_daily_sales",
      "unit_cost",
      "selling_price",
      "expiry_date",
      "supplier_name",
    ],
    [
      "GRC-101",
      "Fresh Paneer 200g",
      "Dairy",
      "24",
      "packs",
      "5",
      "72",
      "95",
      addDays(2),
      "Gokul Dairy Distributors",
    ],
    [
      "GRC-102",
      "Whole Wheat Atta 5kg",
      "Staples",
      "6",
      "bags",
      "8",
      "215",
      "265",
      addDays(95),
      "Shree Annapurna Mills",
    ],
    [
      "GRC-103",
      "Organic Chia Seeds 250g",
      "Health Foods",
      "32",
      "packs",
      "0.3",
      "160",
      "240",
      addDays(140),
      "GreenLeaf Traders",
    ],
  ];

  return rows.map((row) => row.map(escapeCsvField).join(",")).join("\n");
}
