import crypto from "crypto";
import { buildSampleShopPreset } from "@/domain/sampleData";
import type {
  InventoryItem,
  InventoryItemInput,
  SamplePresetKey,
  ShopProfile,
} from "@/domain/types";
import { getInventoryCollection, getShopsCollection } from "./mongodb";

function stripMongoId<T extends object>(doc: T & { _id?: unknown }): T {
  const { _id: _ignored, ...rest } = doc;
  return rest as T;
}

/**
 * Loads an existing shop profile from MongoDB Atlas or seeds a default
 * neighborhood grocery preset on first visit so evaluators have an instant
 * working workspace with zero login barriers.
 */
export async function getOrInitializeShopWorkspace(
  shopId: string,
): Promise<{ shop: ShopProfile; items: InventoryItem[] }> {
  const [shopsCol, inventoryCol] = await Promise.all([
    getShopsCollection(),
    getInventoryCollection(),
  ]);

  const existingShop = await shopsCol.findOne({ shopId });
  if (existingShop) {
    const rawItems = await inventoryCol
      .find({ shopId })
      .sort({ updatedAt: -1 })
      .toArray();
    return {
      shop: stripMongoId(existingShop),
      items: rawItems.map(stripMongoId),
    };
  }

  return seedShopWithPreset(shopId, "grocery");
}

/**
 * Replaces a workspace's profile and inventory with a curated sample local-shop preset.
 */
export async function seedShopWithPreset(
  shopId: string,
  presetKey: SamplePresetKey,
): Promise<{ shop: ShopProfile; items: InventoryItem[] }> {
  const [shopsCol, inventoryCol] = await Promise.all([
    getShopsCollection(),
    getInventoryCollection(),
  ]);

  const preset = buildSampleShopPreset(presetKey);
  const nowIso = new Date().toISOString();

  const shop: ShopProfile = {
    shopId,
    ...preset.profile,
    updatedAt: nowIso,
  };

  const items: InventoryItem[] = preset.items.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    shopId,
    updatedAt: nowIso,
  }));

  await shopsCol.replaceOne({ shopId }, shop, { upsert: true });
  await inventoryCol.deleteMany({ shopId });
  if (items.length > 0) {
    await inventoryCol.insertMany(items);
  }

  return { shop, items };
}

export function createInventoryRecord(
  shopId: string,
  input: InventoryItemInput,
): InventoryItem {
  return {
    ...input,
    id: crypto.randomUUID(),
    shopId,
    updatedAt: new Date().toISOString(),
  };
}
