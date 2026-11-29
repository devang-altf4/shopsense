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
      onNotify("Clipboard unavailable. Select and copy the text manually.");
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 6 cols: Realistic WhatsApp Phone Mockup + Status + Rationale */}
      <div className="space-y-4 lg:col-span-6">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg shadow-slate-900/5">
          {/* WhatsApp Header Chrome */}
          <div className="flex items-center justify-between gap-2 bg-[#075E54] px-5 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-400 text-sm font-black text-slate-950">
                {shop.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h3 className="text-sm font-extrabold leading-tight">
                  WhatsApp Neighborhood Broadcast
                </h3>
                <p className="text-[11px] font-medium text-emerald-100">
                  {shop.name} &bull; {campaign.language.toUpperCase()}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
              Ready
            </span>
          </div>

          {/* Chat Canvas */}
          <div className="bg-[#ECE5DD] p-4 sm:p-5">
            <div className="ml-auto max-w-md rounded-2xl rounded-tr-sm bg-[#DCF8C6] p-4 shadow-sm ring-1 ring-emerald-900/10">
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-900">
                {campaign.promo.whatsappBroadcast}
              </p>
              <div className="mt-2 flex items-center justify-end gap-1 text-[11px] font-semibold text-slate-600">
                <span>Just now</span>
                <CheckCheck
                  className="h-3.5 w-3.5 text-sky-600"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200 bg-white p-4">
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Broadcast", campaign.promo.whatsappBroadcast)
              }
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-800"
            >
              {copiedField === "WhatsApp Broadcast" ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Broadcast"
                ? "Copied!"
                : "Copy Message"}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Open in WhatsApp
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* WhatsApp Status Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              WhatsApp Status Caption
            </h3>
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Status", campaign.promo.whatsappStatus)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              {copiedField === "WhatsApp Status" ? (
                <Check
                  className="h-3.5 w-3.5 text-emerald-700"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Status" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-900 ring-1 ring-slate-200/80">
            {campaign.promo.whatsappStatus}
          </p>
        </div>

        {/* Strategy & Timing */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-950">
            <Sparkles className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Why This Offer Works
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed font-medium text-slate-800">
            {campaign.promo.bundleRationale}
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-xs ring-1 ring-amber-200">
            <Clock className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Best send window: {campaign.promo.bestSendWindow}
          </p>
        </div>
      </div>

      {/* Right 6 cols: Glossy A4 Countertop Shelf-Talker Poster */}
      <div className="flex flex-col gap-3 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            In-Store Countertop Display Poster
          </h3>
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 shadow-xs hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {downloadingPng ? "Preparing..." : "Download PNG"}
            </button>
          </div>
        </div>

        <article
          id="printable-store-poster"
          aria-label="Printable in-store promotional poster"
          className="overflow-hidden rounded-3xl border-[3px] border-slate-950 bg-white shadow-xl shadow-slate-900/10"
        >
          <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-6 py-6 text-white">
            <span className="inline-block rounded-full bg-amber-400 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-slate-950 shadow-sm">
              {campaign.promo.badgeText}
            </span>
            <p className="mt-3 text-xl font-black tracking-tight sm:text-2xl">
              {shop.name}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-300">
              {shop.locality} &bull; {shop.pickupHours}
            </p>
          </div>

          <div className="px-6 py-6 text-center">
            <h4 className="text-2xl font-black uppercase leading-tight tracking-tight text-slate-950 sm:text-3xl">
              {campaign.promo.posterHeadline}
            </h4>
            <p className="mt-2 text-sm font-semibold text-slate-700">
              {campaign.promo.posterSubheadline}
            </p>

            <div className="mt-5 rounded-2xl border-2 border-emerald-700 bg-gradient-to-b from-emerald-50 to-teal-50/70 px-4 py-5 shadow-inner">
              <p className="text-xs font-black uppercase tracking-widest text-emerald-900">
                Save {campaign.discountPercent}% ({savingsStr} Off)
              </p>
              <p className="mt-1 text-5xl font-black tracking-tight tabular-nums text-emerald-800 sm:text-6xl">
                {offerStr}
              </p>
              <p className="mt-1 text-base font-bold text-slate-600 line-through">
                MRP {originalStr}
              </p>
            </div>

            <div className="mt-5">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-600">
                {campaign.mode === "bundle"
                  ? "Neighborhood Combo Pack"
                  : "Featured In-Store Offer"}
              </p>
              <p className="mt-1 text-base font-extrabold text-slate-950">
                {campaign.itemNames.join(" + ")}
              </p>
            </div>

            <div className="mt-5 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3.5 text-amber-950">
              <p className="text-sm font-extrabold">
                {campaign.promo.posterCallout}
              </p>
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
