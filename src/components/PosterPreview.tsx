"use client";

import { useState } from "react";
import {
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Printer,
  Send,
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
      onNotify(`${label} copied and ready to paste.`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onNotify("Clipboard unavailable. Select and copy manually.");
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
    onNotify("In-store display poster downloaded.");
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
      onNotify("High-resolution poster downloaded as PNG.");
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
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left 6 cols: Authentic WhatsApp Broadcast & Status Kit */}
      <div className="space-y-4 lg:col-span-6">
        <div className="overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between gap-2 bg-[#075E54] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 font-mono text-xs font-bold text-white">
                {shop.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h3 className="text-xs font-semibold leading-tight">
                  WhatsApp Broadcast Preview
                </h3>
                <p className="text-[11px] text-emerald-100">
                  {shop.name} &middot; {campaign.language}
                </p>
              </div>
            </div>
            <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase">
              Ready
            </span>
          </div>

          <div className="bg-[#EFEAE2] p-4">
            <div className="ml-auto max-w-md rounded-xl rounded-tr-xs bg-[#D9FDD3] p-3.5 shadow-xs ring-1 ring-black/5">
              <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-900">
                {campaign.promo.whatsappBroadcast}
              </p>
              <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] font-medium text-zinc-600">
                <span>Now</span>
                <CheckCheck
                  className="h-3.5 w-3.5 text-sky-600"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 bg-white p-3.5">
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Broadcast", campaign.promo.whatsappBroadcast)
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
            >
              {copiedField === "WhatsApp Broadcast" ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Broadcast"
                ? "Copied"
                : "Copy Message"}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Open in WhatsApp
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Status Caption */}
        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-zinc-900">
              WhatsApp Status Caption
            </h3>
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Status", campaign.promo.whatsappStatus)
              }
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-100"
            >
              {copiedField === "WhatsApp Status" ? (
                <Check
                  className="h-3 w-3 text-emerald-700"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Status" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2 rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-xs leading-relaxed font-medium text-zinc-800">
            {campaign.promo.whatsappStatus}
          </p>
        </div>

        {/* Merchandising Rationale */}
        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
            <Sparkles
              className="h-3.5 w-3.5 text-emerald-700"
              aria-hidden="true"
            />
            Merchandising Strategy
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-700">
            {campaign.promo.bundleRationale}
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-[11px] font-medium text-zinc-800">
            <Clock className="h-3 w-3 text-zinc-600" aria-hidden="true" />
            Best send window: {campaign.promo.bestSendWindow}
          </p>
        </div>
      </div>

      {/* Right 6 cols: Dotted Studio Canvas + Print-Ready Countertop Poster */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3">
          <div>
            <h3 className="text-xs font-semibold text-zinc-950">
              In-Store Shelf Poster (A4 / Countertop)
            </h3>
            <p className="text-[11px] text-zinc-600">
              High-contrast print layout ready for your counter
            </p>
          </div>
          <div className="no-print flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingPng ? "Rendering..." : "PNG"}
            </button>
          </div>
        </div>

        <div className="bg-studio-dots flex flex-1 items-center justify-center p-4 sm:p-6">
          <article
            id="printable-store-poster"
            aria-label="Printable in-store promotional poster"
            className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-zinc-950 bg-white shadow-xl"
          >
            <div className="bg-zinc-950 px-5 py-5 text-white">
              <span className="inline-block rounded bg-amber-400 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-950">
                {campaign.promo.badgeText}
              </span>
              <p className="mt-3 text-lg font-bold tracking-tight">
                {shop.name}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {shop.locality} &middot; {shop.pickupHours}
              </p>
            </div>

            <div className="px-5 py-6 text-center">
              <h4 className="text-2xl font-extrabold uppercase leading-tight tracking-tight text-zinc-950">
                {campaign.promo.posterHeadline}
              </h4>
              <p className="mt-1.5 text-xs font-medium text-zinc-700">
                {campaign.promo.posterSubheadline}
              </p>

              <div className="mt-5 rounded-xl border-2 border-emerald-700 bg-emerald-50/80 px-4 py-4">
                <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-emerald-900">
                  Save {campaign.discountPercent}% ({savingsStr} Off)
                </p>
                <p className="mt-1 font-mono text-5xl font-extrabold tracking-tight tabular-nums text-emerald-800">
                  {offerStr}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-zinc-600 line-through">
                  MRP {originalStr}
                </p>
              </div>

              <div className="mt-4">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                  {campaign.mode === "bundle"
                    ? "Neighborhood Combo Pack"
                    : "In-Store Offer"}
                </p>
                <p className="mt-1 text-sm font-bold text-zinc-950">
                  {campaign.itemNames.join(" + ")}
                </p>
              </div>

              <div className="mt-5 rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-3 text-amber-950">
                <p className="text-xs font-bold">
                  {campaign.promo.posterCallout}
                </p>
                <p className="mt-1 font-mono text-[11px] font-medium text-amber-900">
                  Valid until {formatShortDate(campaign.validUntil)}
                  {shop.whatsappNumber ? ` · ${shop.whatsappNumber}` : ""}
                </p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
