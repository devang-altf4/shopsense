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
 * Loads an existing shop workspace in a single parallel read, or seeds a
 * default neighborhood grocery shop on first visit for instant exploration.
 */
export async function getOrInitializeShopWorkspace(
  shopId: string,
): Promise<{ shop: ShopProfile; items: InventoryItem[] }> {
  const [shopsCol, inventoryCol] = await Promise.all([
    getShopsCollection(),
    getInventoryCollection(),
  ]);

  const [existingShop, rawItems] = await Promise.all([
    shopsCol.findOne({ shopId }),
    inventoryCol.find({ shopId }).sort({ updatedAt: -1 }).toArray(),
  ]);

  if (existingShop) {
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

  await Promise.all([
    shopsCol.replaceOne({ shopId }, shop, { upsert: true }),
    inventoryCol.deleteMany({ shopId }).then(() =>
      items.length > 0 ? inventoryCol.insertMany(items) : undefined,
    ),
  ]);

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
