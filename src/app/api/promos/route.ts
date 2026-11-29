import { NextResponse } from "next/server";
import { getCampaignsCollection } from "@/lib/mongodb";
import { jsonError, resolveShopId } from "@/lib/validation";

export const dynamic = "force-dynamic";

const CAMPAIGN_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

export async function GET(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  try {
    const campaignsCol = await getCampaignsCollection();
    const docs = await campaignsCol
      .find({ shopId: resolved.shopId })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();
    const campaigns = docs.map(({ _id: _ignored, ...rest }) => rest);
    return NextResponse.json({ campaigns });
  } catch {
    return jsonError("Unable to load promo history.", 500);
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!CAMPAIGN_ID_REGEX.test(id)) {
    return jsonError("Invalid campaign identifier.", 400);
  }

  try {
    const campaignsCol = await getCampaignsCollection();
    const result = await campaignsCol.deleteOne({
      shopId: resolved.shopId,
      id,
    });
    if (result.deletedCount === 0) {
      return jsonError("Campaign not found.", 404);
    }
    return NextResponse.json({ deletedId: id });
  } catch {
    return jsonError("Unable to delete campaign.", 500);
  }
}
