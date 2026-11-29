import { NextResponse } from "next/server";
import { runStockTriage } from "@/domain/triage";
import { getCampaignsCollection } from "@/lib/mongodb";
import { getOrInitializeShopWorkspace } from "@/lib/shopService";
import { jsonError, resolveShopId } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Combined single-round-trip bootstrap endpoint for fast initial render.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  try {
    const [workspace, campaignsCol] = await Promise.all([
      getOrInitializeShopWorkspace(resolved.shopId),
      getCampaignsCollection(),
    ]);

    const campaignDocs = await campaignsCol
      .find({ shopId: resolved.shopId })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();

    const campaigns = campaignDocs.map(({ _id: _ignored, ...rest }) => rest);
    const { triaged, summary } = runStockTriage(
      workspace.items,
      workspace.shop.thresholds,
    );

    return NextResponse.json({
      shop: workspace.shop,
      items: triaged,
      summary,
      campaigns,
    });
  } catch {
    return jsonError("Unable to load your store workspace right now.", 500);
  }
}
