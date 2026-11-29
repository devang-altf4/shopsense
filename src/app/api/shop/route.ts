import { NextResponse } from "next/server";
import { shopProfileInputSchema } from "@/domain/schemas";
import { getShopsCollection } from "@/lib/mongodb";
import { getOrInitializeShopWorkspace } from "@/lib/shopService";
import {
  formatZodError,
  jsonError,
  resolveShopId,
  safeReadJson,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    return NextResponse.json({ shop });
  } catch {
    return jsonError("Unable to load shop profile from database.", 500);
  }
}

export async function PUT(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = shopProfileInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const shopsCol = await getShopsCollection();
    const updatedShop = {
      shopId: resolved.shopId,
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };

    await shopsCol.replaceOne({ shopId: resolved.shopId }, updatedShop, {
      upsert: true,
    });

    return NextResponse.json({ shop: updatedShop });
  } catch {
    return jsonError("Unable to save shop profile.", 500);
  }
}
