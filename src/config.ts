import { homedir } from "node:os";
import { join } from "node:path";
import dotenv from "dotenv";
import type { AppConfig } from "./types.js";

dotenv.config();

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`缺少必填环境变量：${name}`);
  }
  return value;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
function readNumberEnv(name: string, defaultValue: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return defaultValue;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`环境变量 ${name} 必须是正数，当前值：${raw}`);
  }

  return parsed;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export function loadConfig(): AppConfig {
  const tokenStoreDefault = join(homedir(), ".tencent-docs-openapi-mcp", "tokens.json");

  return {
    baseUrl: process.env.TENCENT_DOCS_BASE_URL?.trim() || "https://docs.qq.com",
    clientId: readRequiredEnv("TENCENT_DOCS_CLIENT_ID"),
    clientSecret: readRequiredEnv("TENCENT_DOCS_CLIENT_SECRET"),
    redirectUri: readRequiredEnv("TENCENT_DOCS_REDIRECT_URI"),
    oauthScope: process.env.TENCENT_DOCS_SCOPE?.trim() || "all",
    tokenStorePath: process.env.TENCENT_DOCS_TOKEN_STORE?.trim() || tokenStoreDefault,
    openIdRatePerMinute: readNumberEnv("TENCENT_DOCS_RATE_OPENID_PER_MINUTE", 300),
    fileIdRatePerMinute: readNumberEnv("TENCENT_DOCS_RATE_FILEID_PER_MINUTE", 150),
    importRatePerMinute: readNumberEnv("TENCENT_DOCS_RATE_IMPORT_PER_MINUTE", 60),
    exportRatePerDay: readNumberEnv("TENCENT_DOCS_RATE_EXPORT_PER_DAY", 9)
  };
}
