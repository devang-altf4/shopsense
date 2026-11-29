"use client";

import { Eye, History, Trash2 } from "lucide-react";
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
    <section
      aria-labelledby="campaign-history-heading"
      className="space-y-4"
    >
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2
            id="campaign-history-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-slate-950"
          >
            <History className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            Saved Promotions &amp; Posters
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            Re-open any campaign to copy its WhatsApp copy or reprint its
            in-store display poster.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-800">
          {campaigns.length} saved
        </span>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-14 text-center shadow-sm">
          <p className="text-sm font-extrabold text-slate-900">
            No promotions saved yet.
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Tap &ldquo;Create Promo&rdquo; on any expiring or slow-moving item to
            generate your first WhatsApp &amp; poster kit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-emerald-950">
                      {campaign.discountPercent}% OFF
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                      {campaign.mode} &bull; {campaign.language}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    Until {formatShortDate(campaign.validUntil)}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-slate-950">
                  {campaign.promo.headline}
                </h3>
                <p className="mt-1 text-xs font-semibold text-slate-700">
                  {campaign.itemNames.join(" + ")}
                </p>
                <p className="mt-2 text-lg font-black tabular-nums text-emerald-800">
                  {formatMoney(campaign.offerCombinedPrice, shop.currencySymbol)}{" "}
                  <span className="text-xs font-bold text-slate-500 line-through">
                    {formatMoney(
                      campaign.originalCombinedPrice,
                      shop.currencySymbol,
                    )}
                  </span>
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5">
                <button
                  type="button"
                  onClick={() => onOpenCampaign(campaign)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Poster &amp; Copy
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCampaign(campaign.id)}
                  aria-label={`Delete campaign ${campaign.promo.headline}`}
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-800"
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
