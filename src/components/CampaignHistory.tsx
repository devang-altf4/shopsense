"use client";

import { ArrowUpRight, History, Trash2 } from "lucide-react";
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
    <section aria-labelledby="campaign-history-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:px-5">
        <div>
          <h2
            id="campaign-history-heading"
            className="flex items-center gap-2 text-sm font-semibold text-zinc-950"
          >
            <History className="h-4 w-4 text-zinc-700" aria-hidden="true" />
            Saved Promotions &amp; Posters
          </h2>
          <p className="mt-0.5 text-xs text-zinc-600">
            Re-open any campaign to copy its WhatsApp copy or reprint its
            in-store poster.
          </p>
        </div>
        <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs font-semibold text-zinc-800">
          {campaigns.length} saved
        </span>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-xl border border-zinc-200/90 bg-white py-14 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-sm font-semibold text-zinc-900">
            No promotions saved yet.
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            Click &ldquo;Create Promo&rdquo; on any expiring or slow-moving item
            to generate your first WhatsApp &amp; poster kit.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-zinc-300"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-900">
                      {campaign.discountPercent}% OFF
                    </span>
                    <span className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-zinc-700">
                      {campaign.mode} &middot; {campaign.language}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-600">
                    Until {formatShortDate(campaign.validUntil)}
                  </span>
                </div>

                <h3 className="mt-3 text-sm font-semibold text-zinc-950">
                  {campaign.promo.headline}
                </h3>
                <p className="mt-1 text-xs text-zinc-600">
                  {campaign.itemNames.join(" + ")}
                </p>
                <p className="mt-2.5 font-mono text-lg font-bold tabular-nums text-zinc-950">
                  {formatMoney(campaign.offerCombinedPrice, shop.currencySymbol)}{" "}
                  <span className="text-xs font-medium text-zinc-500 line-through">
                    {formatMoney(
                      campaign.originalCombinedPrice,
                      shop.currencySymbol,
                    )}
                  </span>
                </p>
              </div>

              <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenCampaign(campaign)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
                >
                  Open Poster &amp; Copy
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-emerald-400"
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCampaign(campaign.id)}
                  aria-label={`Delete campaign ${campaign.promo.headline}`}
                  className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
