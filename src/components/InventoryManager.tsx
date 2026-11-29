"use client";

import { useState } from "react";
import {
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  PlusCircle,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import {
  buildInventoryTemplateCsv,
  parseInventoryCsv,
  type CsvParseResult,
} from "@/domain/csv";
import { getIsoDateString } from "@/domain/triage";
import type { ExtractedLedgerItem, InventoryItemInput } from "@/domain/types";

interface InventoryManagerProps {
  shopId: string;
  currencySymbol: string;
  onAddItem: (item: InventoryItemInput) => Promise<void>;
  onBulkImport: (
    items: InventoryItemInput[],
    replaceExisting: boolean,
  ) => Promise<void>;
  onNotify: (message: string) => void;
}

type IngestMode = "ai_scan" | "csv" | "manual";

const MAX_IMAGE_BYTES = 3_500_000;

const SAMPLE_LEDGER_NOTE =
  "20 packs Amul Fresh Dahi 400g MRP 45 cost 35 expires in 2 days sells 5/day\n8 bags Kolam Rice 5kg MRP 440 cost 365 sells 6/day\n18 jars Artisanal Peanut Butter 500g MRP 290 cost 195 sells 0.4/day";

export function InventoryManager({
  shopId,
  currencySymbol,
  onAddItem,
  onBulkImport,
  onNotify,
}: InventoryManagerProps) {
  const [mode, setMode] = useState<IngestMode>("ai_scan");

  // Manual add state
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("General");
  const [quantity, setQuantity] = useState("12");
  const [unit, setUnit] = useState("packs");
  const [avgDailySales, setAvgDailySales] = useState("2");
  const [unitCost, setUnitCost] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [manualSaving, setManualSaving] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // CSV import state
  const [csvPreview, setCsvPreview] = useState<CsvParseResult | null>(null);
  const [csvFileName, setCsvFileName] = useState<string>("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  // AI paper-ledger scanner state
  const [ledgerNotes, setLedgerNotes] = useState("");
  const [ledgerImageName, setLedgerImageName] = useState("");
  const [ledgerImageBase64, setLedgerImageBase64] = useState<string | undefined>(
    undefined,
  );
  const [ledgerImageMime, setLedgerImageMime] = useState<
    "image/jpeg" | "image/png" | "image/webp" | undefined
  >(undefined);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [extractedItems, setExtractedItems] = useState<ExtractedLedgerItem[]>(
    [],
  );
  const [committingExtracted, setCommittingExtracted] = useState(false);

  async function handleManualSubmit(event: React.FormEvent) {
    event.preventDefault();
    setManualSaving(true);
    setManualError(null);
    try {
      await onAddItem({
        sku: sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        name: name.trim(),
        category: category.trim() || "General",
        quantity: Number(quantity),
        unit: unit.trim() || "packs",
        avgDailySales: Number(avgDailySales),
        unitCost: Number(unitCost),
        sellingPrice: Number(sellingPrice),
        expiryDate: expiryDate.trim() ? expiryDate.trim() : null,
        supplierName: supplierName.trim(),
      });
      setSku("");
      setName("");
      setUnitCost("");
      setSellingPrice("");
      setExpiryDate("");
      setSupplierName("");
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : "Could not add item.",
      );
    } finally {
      setManualSaving(false);
    }
  }

  function handleDownloadTemplate() {
    const csv = buildInventoryTemplateCsv(getIsoDateString());
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shopsense-inventory-template.csv";
    a.click();
    URL.revokeObjectURL(url);
    onNotify("Sample CSV template downloaded.");
  }

  async function handleCsvFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    setCsvError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const text = await file.text();
    const parsed = parseInventoryCsv(text);
    setCsvPreview(parsed);
  }

  async function handleCommitCsv() {
    if (!csvPreview || csvPreview.items.length === 0) return;
    setCsvImporting(true);
    setCsvError(null);
    try {
      await onBulkImport(csvPreview.items, replaceExisting);
      setCsvPreview(null);
      setCsvFileName("");
    } catch (err) {
      setCsvError(
        err instanceof Error ? err.message : "Could not import CSV batch.",
      );
    } finally {
      setCsvImporting(false);
    }
  }

  function handleLedgerPhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    setScanError(null);
    const file = event.target.files?.[0];
    if (!file) {
      setLedgerImageBase64(undefined);
      setLedgerImageMime(undefined);
      setLedgerImageName("");
      return;
    }

    if (
      file.type !== "image/jpeg" &&
      file.type !== "image/png" &&
      file.type !== "image/webp"
    ) {
      setScanError("Upload a JPG, PNG, or WEBP photo of your stock register.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setScanError("Image must be under 3.5 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.split(",")[1];
      if (!base64) {
        setScanError("Unable to read image file.");
        return;
      }
      setLedgerImageBase64(base64);
      setLedgerImageMime(file.type as "image/jpeg" | "image/png" | "image/webp");
      setLedgerImageName(file.name);
    };
    reader.readAsDataURL(file);
  }

  async function handleExtractLedger(event: React.FormEvent) {
    event.preventDefault();
    setScanning(true);
    setScanError(null);
    try {
      const res = await fetch("/api/inventory/parse", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-shop-id": shopId,
        },
        body: JSON.stringify({
          rawText: ledgerNotes,
          imageBase64: ledgerImageBase64,
          imageMimeType: ledgerImageMime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to scan stock notes.");
      }
      setExtractedItems(data.items ?? []);
      onNotify(
        `Scanned ${data.items?.length ?? 0} item(s). Review and tap Confirm to add.`,
      );
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "Could not read stock notes.",
      );
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveExtracted() {
    if (extractedItems.length === 0) return;
    setCommittingExtracted(true);
    setScanError(null);
    try {
      const inputs: InventoryItemInput[] = extractedItems.map(
        ({ confidenceNote: _note, ...rest }) => rest,
      );
      await onBulkImport(inputs, false);
      setExtractedItems([]);
      setLedgerNotes("");
      setLedgerImageBase64(undefined);
      setLedgerImageMime(undefined);
      setLedgerImageName("");
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "Could not add scanned items.",
      );
    } finally {
      setCommittingExtracted(false);
    }
  }

  const modeTabs: Array<{
    id: IngestMode;
    label: string;
    hint: string;
    icon: typeof Sparkles;
  }> = [
    {
      id: "ai_scan",
      label: "AI Register Scan",
      hint: "Paste notes or snap photo",
      icon: Sparkles,
    },
    {
      id: "csv",
      label: "Upload CSV",
      hint: "Excel / Sheets export",
      icon: FileSpreadsheet,
    },
    {
      id: "manual",
      label: "Quick Add",
      hint: "Single item entry",
      icon: PlusCircle,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Clean 3-Option Segmented Picker */}
      <div
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        role="group"
        aria-label="Choose how to add daily stock"
      >
        {modeTabs.map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(tab.id)}
              className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-emerald-700 bg-slate-950 text-white shadow-md"
                  : "border-slate-200 bg-white text-slate-900 shadow-xs hover:border-emerald-400"
              }`}
            >
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  active
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-extrabold">{tab.label}</span>
                <span
                  className={`block text-xs ${
                    active ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {tab.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Mode 1: AI Paper-Ledger / Note Scanner */}
      {mode === "ai_scan" && (
        <section
          aria-labelledby="ledger-digitizer-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="ledger-digitizer-heading"
                className="flex items-center gap-2 text-lg font-extrabold text-slate-950"
              >
                <Sparkles
                  className="h-5 w-5 text-emerald-700"
                  aria-hidden="true"
                />
                Turn Paper Notes Into Live Stock
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Type or paste your daily notebook / WhatsApp stock list — or attach
                a photo of your paper register.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLedgerNotes(SAMPLE_LEDGER_NOTE)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 hover:bg-emerald-100"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              Fill Sample Note
            </button>
          </div>

          <form onSubmit={handleExtractLedger} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="ledger-notes-input"
                className="block text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                Daily Stock Notes
              </label>
              <textarea
                id="ledger-notes-input"
                rows={4}
                value={ledgerNotes}
                onChange={(e) => setLedgerNotes(e.target.value)}
                placeholder="Example: 18 packs Amul Dahi 400g MRP 45 cost 36 expires in 2 days sells 4/day"
                className="mt-1.5 w-full rounded-2xl border border-slate-300 p-3.5 text-sm text-slate-900 placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="ledger-photo-input"
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Camera className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                {ledgerImageName
                  ? `Photo ready: ${ledgerImageName}`
                  : "Attach Register Photo (Optional)"}
                <input
                  id="ledger-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleLedgerPhotoChange}
                  className="sr-only"
                />
              </label>

              <button
                type="submit"
                disabled={scanning}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {scanning ? "Scanning Notes..." : "Scan & Structure Stock"}
              </button>
            </div>

            {scanError && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900"
              >
                {scanError}
              </div>
            )}
          </form>

          {extractedItems.length > 0 && (
            <div className="mt-5 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-emerald-950">
                  Review {extractedItems.length} Scanned Item
                  {extractedItems.length === 1 ? "" : "s"}
                </p>
                <button
                  type="button"
                  disabled={committingExtracted}
                  onClick={handleSaveExtracted}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {committingExtracted ? "Adding..." : "Confirm & Add to Store"}
                </button>
              </div>
              <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {extractedItems.map((item, idx) => (
                  <li
                    key={`${item.sku}-${idx}`}
                    className="rounded-xl border border-emerald-200 bg-white p-3 text-xs"
                  >
                    <p className="font-extrabold text-slate-950">{item.name}</p>
                    <p className="mt-1 font-medium text-slate-700">
                      Qty: {item.quantity} {item.unit} &bull; MRP{" "}
                      {currencySymbol}
                      {item.sellingPrice} &bull; Expiry:{" "}
                      {item.expiryDate ?? "None"}
                    </p>
                    <p className="mt-1 text-emerald-900">
                      {item.confidenceNote}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Mode 2: CSV Upload */}
      {mode === "csv" && (
        <section
          aria-labelledby="csv-import-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="csv-import-heading"
                className="flex items-center gap-2 text-lg font-extrabold text-slate-950"
              >
                <FileSpreadsheet
                  className="h-5 w-5 text-emerald-700"
                  aria-hidden="true"
                />
                Import Stock Spreadsheet (.CSV)
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-600">
                Upload your Excel or Google Sheets export (up to 500 items).
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Template
            </button>
          </div>

          <div className="mt-4">
            <label
              htmlFor="csv-upload-input"
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-emerald-600 hover:bg-emerald-50/40"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="mt-3 text-sm font-extrabold text-slate-950">
                {csvFileName || "Tap to choose your .csv stock sheet"}
              </span>
              <span className="mt-1 text-xs text-slate-600">
                Columns: sku, name, category, quantity, unit, avg_daily_sales,
                unit_cost, selling_price, expiry_date
              </span>
              <input
                id="csv-upload-input"
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {csvError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900"
            >
              {csvError}
            </div>
          )}

          {csvPreview && (
            <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-extrabold text-slate-900">
                Ready to import {csvPreview.items.length} item
                {csvPreview.items.length === 1 ? "" : "s"}
                {csvPreview.errors.length > 0
                  ? ` (${csvPreview.errors.length} row issue${csvPreview.errors.length === 1 ? "" : "s"})`
                  : ""}
              </p>

              {csvPreview.errors.length > 0 && (
                <ul
                  role="alert"
                  className="max-h-32 overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
                >
                  {csvPreview.errors.map((err, i) => (
                    <li key={i}>
                      Row {err.rowNumber}: {err.message}
                    </li>
                  ))}
                </ul>
              )}

              {csvPreview.items.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={replaceExisting}
                      onChange={(e) => setReplaceExisting(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-400 text-emerald-700"
                    />
                    Replace existing store list
                  </label>

                  <button
                    type="button"
                    disabled={csvImporting}
                    onClick={handleCommitCsv}
                    className="rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {csvImporting
                      ? "Importing..."
                      : `Import ${csvPreview.items.length} Item(s)`}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Mode 3: Quick Manual Entry */}
      {mode === "manual" && (
        <section
          aria-labelledby="manual-add-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <h2
            id="manual-add-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-slate-950"
          >
            <PlusCircle
              className="h-5 w-5 text-emerald-700"
              aria-hidden="true"
            />
            Add a Single Product
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            Log a fresh shelf delivery and immediately calculate expiry &amp;
            restock alerts.
          </p>

          <form onSubmit={handleManualSubmit} className="mt-4 space-y-4">
            {manualError && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900"
              >
                {manualError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="add-name"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Product Name *
                </label>
                <input
                  id="add-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Fresh Malai Paneer 200g"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-sku"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Item Code / SKU
                </label>
                <input
                  id="add-sku"
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-category"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Category *
                </label>
                <input
                  id="add-category"
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-qty"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Quantity In Stock *
                </label>
                <input
                  id="add-qty"
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-unit"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Unit *
                </label>
                <input
                  id="add-unit"
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="packs, loaves, bottles"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-cost"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Cost Price ({currencySymbol}) *
                </label>
                <input
                  id="add-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-price"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Selling Price / MRP ({currencySymbol}) *
                </label>
                <input
                  id="add-price"
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-velocity"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Avg Daily Sales *
                </label>
                <input
                  id="add-velocity"
                  type="number"
                  min={0}
                  step="0.1"
                  required
                  value={avgDailySales}
                  onChange={(e) => setAvgDailySales(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="add-expiry"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Expiry Date (Optional)
                </label>
                <input
                  id="add-expiry"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="add-supplier"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Supplier Name (Optional)
                </label>
                <input
                  id="add-supplier"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Used when generating your WhatsApp reorder list"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={manualSaving}
              className="w-full rounded-xl bg-emerald-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {manualSaving ? "Saving Item..." : "Add Item to Store"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
