"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  Printer,
  Sparkles,
} from "lucide-react";
import type { PromoCampaign, ShopProfile } from "@/domain/types";
import {
  buildPosterSvgMarkup,
  buildWhatsAppShareUrl,
  formatMoney,
  formatShortDate,
} from "@/lib/format";

interface PosterPreviewProps {
  campaign: PromoCampaign;
  shop: ShopProfile;
  onNotify: (message: string) => void;
}

export function PosterPreview({ campaign, shop, onNotify }: PosterPreviewProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const originalStr = formatMoney(
    campaign.originalCombinedPrice,
    shop.currencySymbol,
  );
  const offerStr = formatMoney(campaign.offerCombinedPrice, shop.currencySymbol);
  const savingsStr = formatMoney(
    Math.max(0, campaign.originalCombinedPrice - campaign.offerCombinedPrice),
    shop.currencySymbol,
  );

  async function copyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      onNotify(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onNotify("Clipboard access blocked by browser. Select text manually.");
    }
  }

  function handleDownloadSvg() {
    const svg = buildPosterSvgMarkup(campaign, shop);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shopsense-poster-${campaign.id.slice(0, 8)}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify("In-store display poster downloaded as SVG.");
  }

  async function handleDownloadPng() {
    setDownloadingPng(true);
    try {
      const svg = buildPosterSvgMarkup(campaign, shop);
      const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);

      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = 840;
          canvas.height = 1188;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(svgUrl);
            reject(new Error("Canvas unavailable"));
            return;
          }
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(svgUrl);

          const pngUrl = canvas.toDataURL("image/png");
          const link = document.createElement("a");
          link.href = pngUrl;
          link.download = `shopsense-poster-${campaign.id.slice(0, 8)}.png`;
          link.click();
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          reject(new Error("Poster render error"));
        };
        img.src = svgUrl;
      });
      onNotify("High-res in-store poster downloaded as PNG.");
    } catch {
      handleDownloadSvg();
    } finally {
      setDownloadingPng(false);
    }
  }

  const whatsappUrl = buildWhatsAppShareUrl(
    campaign.promo.whatsappBroadcast,
    shop.whatsappNumber,
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Left: WhatsApp & Local Channel Copy */}
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquare
                className="h-4 w-4 text-emerald-700"
                aria-hidden="true"
              />
              WhatsApp Broadcast Copy
            </h3>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-900">
              {campaign.language}
            </span>
          </div>

          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm leading-relaxed whitespace-pre-line text-slate-900">
            {campaign.promo.whatsappBroadcast}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Broadcast", campaign.promo.whatsappBroadcast)
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
            >
              {copiedField === "WhatsApp Broadcast" ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Broadcast" ? "Copied" : "Copy Broadcast"}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open in WhatsApp
            </a>
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              WhatsApp Status Caption
            </h3>
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Status", campaign.promo.whatsappStatus)
              }
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              {copiedField === "WhatsApp Status" ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Status" ? "Copied" : "Copy Status"}
            </button>
          </div>
          <p className="mt-2 rounded-lg bg-slate-100 p-3 text-sm font-medium text-slate-800">
            {campaign.promo.whatsappStatus}
          </p>
        </div>

        <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-amber-700" aria-hidden="true" />
            AI Merchandising Rationale
          </h3>
          <p className="mt-2 text-sm text-slate-700">
            {campaign.promo.bundleRationale}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-slate-800">
              <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Best send window: {campaign.promo.bestSendWindow}
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-slate-700">
              Generated with {campaign.modelUsed}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Printable / Downloadable In-Store Shelf-Talker Poster */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            In-Store Display Poster (A4 / Countertop)
          </h3>
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Poster
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {downloadingPng ? "Rendering..." : "Download PNG"}
            </button>
          </div>
        </div>

        <article
          id="printable-store-poster"
          aria-label="Printable in-store promotional poster"
          className="overflow-hidden rounded-2xl border-4 border-slate-900 bg-white shadow-md"
        >
          <div className="bg-slate-900 px-6 py-5 text-white">
            <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-slate-950">
              {campaign.promo.badgeText}
            </span>
            <p className="mt-3 text-xl font-extrabold tracking-tight">
              {shop.name}
            </p>
            <p className="text-xs font-medium text-slate-300">
              {shop.locality} &bull; {shop.pickupHours}
            </p>
          </div>

          <div className="px-6 py-6 text-center">
            <h4 className="text-2xl font-black uppercase leading-tight tracking-tight text-slate-900 sm:text-3xl">
              {campaign.promo.posterHeadline}
            </h4>
            <p className="mt-2 text-sm font-semibold text-slate-700">
              {campaign.promo.posterSubheadline}
            </p>

            <div className="mt-5 rounded-xl border-2 border-emerald-700 bg-emerald-50 px-4 py-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                Save {campaign.discountPercent}% ({savingsStr} Off)
              </p>
              <p className="mt-1 text-5xl font-black tracking-tight text-emerald-800">
                {offerStr}
              </p>
              <p className="mt-1 text-base font-bold text-slate-600 line-through">
                MRP {originalStr}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {campaign.mode === "bundle"
                  ? "Neighborhood Combo Pack"
                  : "Featured In-Store Offer"}
              </p>
              <p className="mt-1 text-base font-extrabold text-slate-900">
                {campaign.itemNames.join(" + ")}
              </p>
            </div>

            <div className="mt-5 rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-amber-950">
              <p className="text-sm font-bold">{campaign.promo.posterCallout}</p>
              <p className="mt-1 text-xs font-semibold text-amber-900">
                Valid until {formatShortDate(campaign.validUntil)}
                {shop.whatsappNumber ? ` • WhatsApp: ${shop.whatsappNumber}` : ""}
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
