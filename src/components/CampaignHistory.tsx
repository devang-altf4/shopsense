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
      className="rounded-xl border border-slate-300 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <h2
            id="campaign-history-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-slate-900"
          >
            <History className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            Saved Neighborhood Promo Campaigns
          </h2>
          <p className="text-xs font-medium text-slate-600">
            Persisted in MongoDB Atlas. Re-open any campaign to copy WhatsApp text
            or reprint its countertop poster.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
          {campaigns.length} saved
        </span>
      </div>

      {campaigns.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm font-bold text-slate-800">
            No promotions generated yet.
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Select an expiring or slow-moving item from Stock Triage and click
            &ldquo;Create Promo&rdquo; to generate your first WhatsApp &amp; poster
            kit.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-200">
          {campaigns.map((campaign) => (
            <li
              key={campaign.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                    {campaign.discountPercent}% OFF
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                    {campaign.mode} &bull; {campaign.language}
                  </span>
                  <span className="text-xs text-slate-600">
                    Valid until {formatShortDate(campaign.validUntil)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-extrabold text-slate-900">
                  {campaign.promo.headline}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-700">
                  {campaign.itemNames.join(" + ")} &bull;{" "}
                  {formatMoney(campaign.offerCombinedPrice, shop.currencySymbol)}{" "}
                  <span className="text-slate-500 line-through">
                    {formatMoney(
                      campaign.originalCombinedPrice,
                      shop.currencySymbol,
                    )}
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCampaign(campaign)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Open Poster &amp; Copy
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCampaign(campaign.id)}
                  aria-label={`Delete campaign ${campaign.promo.headline}`}
                  className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
