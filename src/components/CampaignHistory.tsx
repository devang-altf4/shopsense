"use client";

import { ArrowRight, History, Trash2 } from "lucide-react";
import type { PromoCampaign, ShopProfile } from "@/domain/types";
import { formatMoney, formatShortDate } from "@/lib/format";

interface CampaignHistoryProps {
  shop: ShopProfile;
  campaigns: PromoCampaign[];
  onOpenCampaign: (campaign: PromoCampaign) => void;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
}

export function CampaignHistory({
  shop,
  campaigns,
  onOpenCampaign,
  onDeleteCampaign,
}: CampaignHistoryProps) {
  return (
    <section aria-labelledby="campaign-history-heading" className="space-y-5">
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(20,24,31,0.05)] ring-1 ring-[#E4E7F2]/80">
        <div>
          <h2
            id="campaign-history-heading"
            className="flex items-center gap-2 font-display text-lg font-bold text-[#181C23]"
          >
            <History className="h-5 w-5 text-[#0F5132]" aria-hidden="true" />
            Saved Neighborhood Deals
          </h2>
          <p className="mt-0.5 text-xs text-[#404942]">
            Re-open any deal to copy WhatsApp broadcasts or reprint countertop
            standees.
          </p>
        </div>
        <span className="rounded-full bg-[#EBEEF8] px-3 py-1 text-xs font-bold text-[#181C23]">
          {campaigns.length} saved
        </span>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-3xl bg-white py-14 text-center shadow-sm ring-1 ring-[#E4E7F2]">
          <p className="font-display text-base font-bold text-[#181C23]">
            No promotions saved yet.
          </p>
          <p className="mt-1 text-xs text-[#404942]">
            Tap &ldquo;Promo Studio&rdquo; on any expiring or slow-moving card
            to generate your first deal kit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="flex flex-col justify-between rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(20,24,31,0.05)] ring-1 ring-[#E4E7F2]/80 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#9FF1BD] px-2.5 py-0.5 text-xs font-extrabold text-[#005230]">
                    -{campaign.discountPercent}% OFF
                  </span>
                  <span className="text-[11px] font-semibold text-[#5B645E]">
                    Until {formatShortDate(campaign.validUntil)}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-base font-bold text-[#181C23]">
                  {campaign.promo.headline}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#404942]">
                  {campaign.itemNames.join(" + ")}
                </p>

                <div className="mt-3.5 flex items-baseline gap-2 rounded-2xl bg-[#F1F3FE] px-3.5 py-2.5">
                  <span className="font-display text-xl font-extrabold tabular-nums text-[#0F5132]">
                    {formatMoney(campaign.offerCombinedPrice, shop.currencySymbol)}
                  </span>
                  <span className="text-xs font-semibold text-[#707971] line-through">
                    {formatMoney(
                      campaign.originalCombinedPrice,
                      shop.currencySymbol,
                    )}
                  </span>
                  <span className="ml-auto text-[11px] font-bold uppercase text-[#404942]">
                    {campaign.language}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-[#EBEEF8] pt-3.5">
                <button
                  type="button"
                  onClick={() => onOpenCampaign(campaign)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0F5132] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#146C43]"
                >
                  Open Poster &amp; Copy
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCampaign(campaign.id)}
                  aria-label={`Delete campaign ${campaign.promo.headline}`}
                  className="rounded-full bg-[#EBEEF8] p-2 text-[#404942] hover:bg-[#FFDAD6] hover:text-[#93000A]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
