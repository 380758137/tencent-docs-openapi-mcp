import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { StoredTokenFile, TokenRecord } from "./types.js";

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
function createEmptyStore(): StoredTokenFile {
  return {
    records: {},
    updatedAt: new Date(0).toISOString()
  };
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export class TokenStore {
  private readonly storePath: string;

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  constructor(storePath: string) {
    this.storePath = storePath;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async read(): Promise<StoredTokenFile> {
    try {
      const raw = await readFile(this.storePath, "utf-8");
      const parsed = JSON.parse(raw) as StoredTokenFile;

      if (!parsed.records || typeof parsed.records !== "object") {
        return createEmptyStore();
      }

      return {
        defaultOpenId: parsed.defaultOpenId,
        records: parsed.records,
        updatedAt: parsed.updatedAt || new Date().toISOString()
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return createEmptyStore();
      }

      throw error;
    }
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async write(data: StoredTokenFile): Promise<void> {
    await mkdir(dirname(this.storePath), { recursive: true });
    await writeFile(this.storePath, JSON.stringify(data, null, 2), "utf-8");
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async upsert(record: TokenRecord, makeDefault = true): Promise<void> {
    const store = await this.read();
    store.records[record.openId] = record;
    store.updatedAt = new Date().toISOString();

    if (makeDefault || !store.defaultOpenId) {
      store.defaultOpenId = record.openId;
    }

    await this.write(store);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async get(openId?: string): Promise<TokenRecord | undefined> {
    const store = await this.read();
    const resolvedOpenId = openId || store.defaultOpenId;
    if (!resolvedOpenId) {
      return undefined;
    }

    return store.records[resolvedOpenId];
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async setDefaultOpenId(openId: string): Promise<void> {
    const store = await this.read();
    if (!store.records[openId]) {
      throw new Error(`指定 openId 不存在：${openId}`);
    }

    store.defaultOpenId = openId;
    store.updatedAt = new Date().toISOString();
    await this.write(store);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async list(): Promise<TokenRecord[]> {
    const store = await this.read();
    return Object.values(store.records);
  }
}
