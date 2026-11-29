import { NextResponse } from "next/server";
import { bulkImportRequestSchema } from "@/domain/schemas";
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

export async function POST(request: Request): Promise<NextResponse> {
  const resolved = resolveShopId(request);
  if ("error" in resolved) return resolved.error;

  const body = await safeReadJson(request);
  if ("error" in body) return body.error;

  const parsed = bulkImportRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(formatZodError(parsed.error), 400);
  }

  try {
    const { shop } = await getOrInitializeShopWorkspace(resolved.shopId);
    const inventoryCol = await getInventoryCollection();

    if (parsed.data.replaceExisting) {
      await inventoryCol.deleteMany({ shopId: resolved.shopId });
    }

    const records = parsed.data.items.map((item) =>
      createInventoryRecord(resolved.shopId, item),
    );
    await inventoryCol.insertMany(records);

    const allDocs = await inventoryCol
      .find({ shopId: resolved.shopId })
      .sort({ updatedAt: -1 })
      .toArray();
    const cleanItems = allDocs.map(({ _id: _ignored, ...rest }) => rest);
    const { triaged, summary } = runStockTriage(cleanItems, shop.thresholds);

    return NextResponse.json(
      {
        importedCount: records.length,
        items: triaged,
        summary,
      },
      { status: 201 },
    );
  } catch {
    return jsonError("Unable to import inventory batch.", 500);
  }
}
