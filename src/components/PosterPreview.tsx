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
      {/* Left 6 cols: WhatsApp Broadcast & Status */}
      <div className="space-y-4 lg:col-span-6">
        <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
          <div className="flex items-center justify-between gap-2 bg-[#1D1D1F] px-5 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#30D158] font-display text-sm font-bold text-[#1D1D1F]">
                {shop.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h3 className="font-display text-sm font-bold leading-tight">
                  WhatsApp Neighborhood Broadcast
                </h3>
                <p className="text-[11px] text-[#A1A1A6]">
                  {shop.name} &bull; {campaign.language}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase">
              Ready
            </span>
          </div>

          <div className="bg-[#EFEAE2] p-5">
            <div className="ml-auto max-w-md rounded-2xl rounded-tr-xs bg-[#D9FDD3] p-4 shadow-xs ring-1 ring-black/5">
              <p className="text-sm leading-relaxed whitespace-pre-line text-[#1D1D1F]">
                {campaign.promo.whatsappBroadcast}
              </p>
              <div className="mt-2 flex items-center justify-end gap-1 text-[10px] font-semibold text-[#6E6E73]">
                <span>Just now</span>
                <CheckCheck
                  className="h-3.5 w-3.5 text-[#0071E3]"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 bg-white p-4">
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Broadcast", campaign.promo.whatsappBroadcast)
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F2F2F7] px-4 py-2.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#E5E5EA]"
            >
              {copiedField === "WhatsApp Broadcast" ? (
                <Check className="h-3.5 w-3.5 text-[#1B7A37]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Broadcast" ? "Copied" : "Copy Message"}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0077ED]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Open in WhatsApp
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="rounded-[28px] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
              WhatsApp Status Caption
            </h3>
            <button
              type="button"
              onClick={() =>
                copyText("WhatsApp Status", campaign.promo.whatsappStatus)
              }
              className="inline-flex items-center gap-1 rounded-full bg-[#F2F2F7] px-3 py-1 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]"
            >
              {copiedField === "WhatsApp Status" ? (
                <Check
                  className="h-3 w-3 text-[#1B7A37]"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {copiedField === "WhatsApp Status" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2.5 rounded-2xl bg-[#F5F5F7] p-3.5 text-xs leading-relaxed font-medium text-[#1D1D1F]">
            {campaign.promo.whatsappStatus}
          </p>
        </div>

        <div className="rounded-[28px] bg-white p-5 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#1D1D1F]">
            <Sparkles
              className="h-4 w-4 text-[#0071E3]"
              aria-hidden="true"
            />
            Why This Offer Works
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">
            {campaign.promo.bundleRationale}
          </p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EBF4FF] px-3 py-1 text-[11px] font-semibold text-[#0071E3]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Best send window: {campaign.promo.bestSendWindow}
          </p>
        </div>
      </div>

      {/* Right 6 cols: Print-Ready Countertop Poster */}
      <div className="flex flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2F2F7] px-5 py-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
              In-Store Countertop Standee (A4)
            </h3>
            <p className="text-xs text-[#6E6E73]">
              Ready to print or share as a crisp image
            </p>
          </div>
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F2F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingPng ? "Preparing..." : "Download PNG"}
            </button>
          </div>
        </div>

        <div className="bg-studio-dots flex flex-1 items-center justify-center p-5 sm:p-7">
          <article
            id="printable-store-poster"
            aria-label="Printable in-store promotional poster"
            className="w-full max-w-md overflow-hidden rounded-3xl border-[3px] border-[#1D1D1F] bg-white shadow-xl"
          >
            <div className="bg-[#1D1D1F] px-6 py-5 text-white">
              <span className="inline-block rounded-full bg-[#0071E3] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                {campaign.promo.badgeText}
              </span>
              <p className="mt-3 font-display text-xl font-bold tracking-tight">
                {shop.name}
              </p>
              <p className="mt-0.5 text-xs text-[#A1A1A6]">
                {shop.locality} &bull; {shop.pickupHours}
              </p>
            </div>

            <div className="px-6 py-6 text-center">
              <h4 className="font-display text-2xl font-extrabold uppercase leading-tight tracking-tight text-[#1D1D1F]">
                {campaign.promo.posterHeadline}
              </h4>
              <p className="mt-1.5 text-xs font-medium text-[#6E6E73]">
                {campaign.promo.posterSubheadline}
              </p>

              <div className="mt-5 rounded-2xl border-2 border-[#0071E3] bg-[#EBF4FF] px-4 py-5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#005BB5]">
                  Save {campaign.discountPercent}% ({savingsStr} Off)
                </p>
                <p className="mt-1 font-display text-5xl font-extrabold tracking-tight tabular-nums text-[#1D1D1F]">
                  {offerStr}
                </p>
                <p className="mt-1 text-sm font-semibold text-[#6E6E73] line-through">
                  MRP {originalStr}
                </p>
              </div>

              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#6E6E73]">
                  {campaign.mode === "bundle"
                    ? "Neighborhood Combo Pack"
                    : "In-Store Offer"}
                </p>
                <p className="mt-1 font-display text-base font-bold text-[#1D1D1F]">
                  {campaign.itemNames.join(" + ")}
                </p>
              </div>

              <div className="mt-5 rounded-2xl bg-[#F5F5F7] px-4 py-3 text-[#1D1D1F] ring-1 ring-black/[0.06]">
                <p className="text-xs font-bold">
                  {campaign.promo.posterCallout}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#6E6E73]">
                  Valid until {formatShortDate(campaign.validUntil)}
                  {shop.whatsappNumber ? ` • ${shop.whatsappNumber}` : ""}
                </p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
