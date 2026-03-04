/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface AppConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  oauthScope: string;
  tokenStorePath: string;
  openIdRatePerMinute: number;
  fileIdRatePerMinute: number;
  importRatePerMinute: number;
  exportRatePerDay: number;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface OAuthTokenPayload {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type?: string;
  user_id: string;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface TokenRecord {
  openId: string;
  accessToken: string;
  refreshToken?: string;
  scope?: string;
  tokenType?: string;
  expiresInSeconds: number;
  obtainedAtMs: number;
  expiresAtMs: number;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface StoredTokenFile {
  defaultOpenId?: string;
  records: Record<string, TokenRecord>;
  updatedAt: string;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface TencentOpenApiEnvelope<T> {
  ret: number;
  msg?: string;
  data?: T;
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export interface RequestOptions {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  form?: Record<string, string | number | boolean | undefined>;
  openId?: string;
}
