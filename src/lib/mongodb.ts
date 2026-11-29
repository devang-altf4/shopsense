import { MongoClient, type Collection, type Db } from "mongodb";
import type { InventoryItem, PromoCampaign, ShopProfile } from "@/domain/types";

interface GlobalMongoCache {
  clientPromise?: Promise<MongoClient>;
  indexesEnsured?: boolean;
}

const globalForMongo = globalThis as typeof globalThis & {
  __shopsenseMongo?: GlobalMongoCache;
};

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured. Set MONGODB_URI in your server environment.",
    );
  }
  return uri;
}

function getDbName(): string {
  return process.env.MONGODB_DB_NAME?.trim() || "shopsense";
}

async function getClient(): Promise<MongoClient> {
  if (!globalForMongo.__shopsenseMongo) {
    globalForMongo.__shopsenseMongo = {};
  }

  if (!globalForMongo.__shopsenseMongo.clientPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
    });
    globalForMongo.__shopsenseMongo.clientPromise = client.connect().catch((err) => {
      // Clear rejected promise so subsequent requests can retry cleanly
      if (globalForMongo.__shopsenseMongo) {
        globalForMongo.__shopsenseMongo.clientPromise = undefined;
      }
      throw err;
    });
  }

  return globalForMongo.__shopsenseMongo.clientPromise;
}

export async function getDatabase(): Promise<Db> {
  const client = await getClient();
  const db = client.db(getDbName());

  if (!globalForMongo.__shopsenseMongo?.indexesEnsured) {
    await Promise.all([
      db.collection<ShopProfile>("shops").createIndex({ shopId: 1 }, { unique: true }),
      db
        .collection<InventoryItem>("inventory")
        .createIndex({ shopId: 1, id: 1 }, { unique: true }),
      db
        .collection<InventoryItem>("inventory")
        .createIndex({ shopId: 1, expiryDate: 1 }),
      db
        .collection<PromoCampaign>("campaigns")
        .createIndex({ shopId: 1, createdAt: -1 }),
    ]);
    if (globalForMongo.__shopsenseMongo) {
      globalForMongo.__shopsenseMongo.indexesEnsured = true;
    }
  }

  return db;
}

export async function getShopsCollection(): Promise<Collection<ShopProfile>> {
  const db = await getDatabase();
  return db.collection<ShopProfile>("shops");
}

export async function getInventoryCollection(): Promise<Collection<InventoryItem>> {
  const db = await getDatabase();
  return db.collection<InventoryItem>("inventory");
}

export async function getCampaignsCollection(): Promise<Collection<PromoCampaign>> {
  const db = await getDatabase();
  return db.collection<PromoCampaign>("campaigns");
}

export async function pingDatabase(): Promise<boolean> {
  const db = await getDatabase();
  await db.command({ ping: 1 });
  return true;
}
