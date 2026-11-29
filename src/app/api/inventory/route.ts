import { NextResponse } from "next/server";
import { inventoryItemInputSchema } from "@/domain/schemas";
import { runStockTriage } from "@/domain/triage";
import { getInventoryCollection } from "@/lib/mongodb";
import {
  createInventoryRecord,
  getOrInitializeShopWorkspace,
} from "@/lib/shopService";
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
    const { shop, items } = await getOrInitializeShopWorkspace(resolved.shopId);
    const { triaged, summary } = runStockTriage(items, shop.thresholds);
    return NextResponse.json({ shop, items: triaged, summary });
  } catch {
    return jsonError("Unable to load store inventory right now.", 500);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = inventoryItemInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    const inventoryCol = await getInventoryCollection();
    const record = createInventoryRecord(resolved.shopId, parsed.data);
    await inventoryCol.insertOne(record);

    const allDocs = await inventoryCol
      .find({ shopId: resolved.shopId })
      .sort({ updatedAt: -1 })
      .toArray();
    const cleanItems = allDocs.map(({ _id: _ignored, ...rest }) => rest);
    const { triaged, summary } = runStockTriage(cleanItems, shop.thresholds);

    return NextResponse.json(
      { item: record, items: triaged, summary },
      { status: 201 },
    );
  } catch {
    return jsonError("Unable to save inventory item.", 500);
  }
}
