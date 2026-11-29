import { NextResponse } from "next/server";
import { inventoryItemPatchSchema } from "@/domain/schemas";
import { runStockTriage } from "@/domain/triage";
import { getInventoryCollection } from "@/lib/mongodb";
import { getOrInitializeShopWorkspace } from "@/lib/shopService";
import {
  formatZodError,
  jsonError,
  resolveShopId,
  safeReadJson,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const ITEM_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const { id } = await context.params;
  if (!ITEM_ID_REGEX.test(id)) {
    return jsonError("Invalid inventory item identifier.", 400);
  }

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = inventoryItemPatchSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    const inventoryCol = await getInventoryCollection();
    const result = await inventoryCol.findOneAndUpdate(
      { shopId: resolved.shopId, id },
      {
        $set: {
          ...parsed.data,
          updatedAt: new Date().toISOString(),
        },
      },
      { returnDocument: "after" },
    );

    if (!result) {
      return jsonError("Inventory item not found.", 404);
    }

    const allDocs = await inventoryCol
      .find({ shopId: resolved.shopId })
      .sort({ updatedAt: -1 })
      .toArray();
    const cleanItems = allDocs.map(({ _id: _ignored, ...rest }) => rest);
    const { triaged, summary } = runStockTriage(cleanItems, shop.thresholds);

    const { _id: _ignored, ...updatedItem } = result;
    return NextResponse.json({ item: updatedItem, items: triaged, summary });
  } catch {
    return jsonError("Unable to update inventory item.", 500);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const { id } = await context.params;
  if (!ITEM_ID_REGEX.test(id)) {
    return jsonError("Invalid inventory item identifier.", 400);
  }

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    const inventoryCol = await getInventoryCollection();
    const deleted = await inventoryCol.deleteOne({
      shopId: resolved.shopId,
      id,
    });

    if (deleted.deletedCount === 0) {
      return jsonError("Inventory item not found.", 404);
    }

    const allDocs = await inventoryCol
      .find({ shopId: resolved.shopId })
      .sort({ updatedAt: -1 })
      .toArray();
    const cleanItems = allDocs.map(({ _id: _ignored, ...rest }) => rest);
    const { triaged, summary } = runStockTriage(cleanItems, shop.thresholds);

    return NextResponse.json({ deletedId: id, items: triaged, summary });
  } catch {
    return jsonError("Unable to delete inventory item.", 500);
  }
}
