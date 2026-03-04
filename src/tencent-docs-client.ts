import type {
  AppConfig,
  OAuthTokenPayload,
  RequestOptions,
  TencentOpenApiEnvelope,
  TokenRecord
} from "./types.js";
import { SlidingWindowRateLimiter } from "./rate-limiter.js";
import { TokenStore } from "./token-store.js";

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export class TencentDocsClient {
  private readonly config: AppConfig;
  private readonly tokenStore: TokenStore;
  private readonly limiter: SlidingWindowRateLimiter;

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  constructor(config: AppConfig, tokenStore: TokenStore, limiter: SlidingWindowRateLimiter) {
    this.config = config;
    this.tokenStore = tokenStore;
    this.limiter = limiter;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  buildAuthorizeUrl(state?: string, scope?: string, redirectUri?: string): string {
    const url = new URL("/oauth/v2/authorize", this.config.baseUrl);
    url.searchParams.set("client_id", this.config.clientId);
    url.searchParams.set("redirect_uri", redirectUri || this.config.redirectUri);
    url.searchParams.set("scope", scope || this.config.oauthScope);
    url.searchParams.set("response_type", "code");

    if (state) {
      url.searchParams.set("state", state);
    }

    return url.toString();
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async exchangeCode(code: string, redirectUri?: string, makeDefault = true): Promise<TokenRecord> {
    const payload = await this.requestOAuthToken({
      grant_type: "authorization_code",
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code,
      redirect_uri: redirectUri || this.config.redirectUri
    });

    const record = this.toTokenRecord(payload);
    await this.tokenStore.upsert(record, makeDefault);
    return record;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async refreshByOpenId(openId?: string, makeDefault = false): Promise<TokenRecord> {
    const existing = await this.tokenStore.get(openId);
    if (!existing) {
      throw new Error("未找到可刷新的 token，请先执行 code 换 token");
    }

    if (!existing.refreshToken) {
      throw new Error(`openId=${existing.openId} 缺少 refresh_token，无法刷新`);
    }

    return this.refreshByRefreshToken(existing.refreshToken, existing.openId, makeDefault);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async refreshByRefreshToken(refreshToken: string, openIdHint?: string, makeDefault = false): Promise<TokenRecord> {
    const payload = await this.requestOAuthToken({
      grant_type: "refresh_token",
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      refresh_token: refreshToken
    });

    const record = this.toTokenRecord(payload, openIdHint);
    await this.tokenStore.upsert(record, makeDefault);
    return record;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async setDefaultOpenId(openId: string): Promise<void> {
    await this.tokenStore.setDefaultOpenId(openId);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async listTokenProfiles(): Promise<Array<Pick<TokenRecord, "openId" | "scope" | "expiresAtMs" | "obtainedAtMs">>> {
    const list = await this.tokenStore.list();
    return list.map((item) => ({
      openId: item.openId,
      scope: item.scope,
      expiresAtMs: item.expiresAtMs,
      obtainedAtMs: item.obtainedAtMs
    }));
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async callOpenApi<T>(options: RequestOptions): Promise<TencentOpenApiEnvelope<T>> {
    const token = await this.resolveAccessToken(options.openId);
    this.applyLocalRateLimit(options.path, token.openId);

    const url = new URL(options.path, this.config.baseUrl);
    for (const [key, value] of Object.entries(options.query || {})) {
      if (value === undefined) {
        continue;
      }
      url.searchParams.set(key, String(value));
    }

    const headers: Record<string, string> = {
      "Access-Token": token.accessToken,
      "Client-Id": this.config.clientId,
      "Open-Id": token.openId
    };

    let body: string | undefined;
    if (options.form && Object.keys(options.form).length > 0) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(options.form)) {
        if (value === undefined) {
          continue;
        }
        params.set(key, String(value));
      }

      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = params.toString();
    }

    const response = await fetch(url, {
      method: options.method,
      headers,
      body
    });

    const responseText = await response.text();
    const json = this.tryParseJson(responseText);

    if (!response.ok) {
      const payloadText = json ? JSON.stringify(json) : responseText;
      throw new Error(`OpenAPI HTTP 错误：status=${response.status} body=${payloadText}`);
    }

    if (!json) {
      throw new Error(`OpenAPI 返回非 JSON 响应：${responseText}`);
    }

    const envelope = json as TencentOpenApiEnvelope<T>;
    if (typeof envelope.ret === "number" && envelope.ret !== 0) {
      throw new Error(`OpenAPI 业务错误：ret=${envelope.ret} msg=${envelope.msg || "未知错误"}`);
    }

    return envelope;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async resolveAccessToken(openId?: string): Promise<TokenRecord> {
    const existing = await this.tokenStore.get(openId);
    if (!existing) {
      throw new Error("未找到 token，请先使用 OAuth 授权并换取 token");
    }

    const safeRefreshWindowMs = 120 * 1000;
    if (existing.expiresAtMs - Date.now() <= safeRefreshWindowMs) {
      if (!existing.refreshToken) {
        throw new Error(`openId=${existing.openId} 的 token 即将过期，且缺少 refresh_token`);
      }

      return this.refreshByRefreshToken(existing.refreshToken, existing.openId);
    }

    return existing;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async requestOAuthToken(form: Record<string, string>): Promise<OAuthTokenPayload> {
    const url = new URL("/oauth/v2/token", this.config.baseUrl);
    const body = new URLSearchParams(form).toString();

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body
    });

    const responseText = await response.text();
    const json = this.tryParseJson(responseText);

    if (!response.ok) {
      const payloadText = json ? JSON.stringify(json) : responseText;
      throw new Error(`OAuth HTTP 错误：status=${response.status} body=${payloadText}`);
    }

    if (!json) {
      throw new Error(`OAuth 返回非 JSON 响应：${responseText}`);
    }

    if ((json as Record<string, unknown>).error) {
      throw new Error(`OAuth 业务错误：${JSON.stringify(json)}`);
    }

    return json as OAuthTokenPayload;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private toTokenRecord(payload: OAuthTokenPayload, openIdHint?: string): TokenRecord {
    const obtainedAtMs = Date.now();
    const expiresInSeconds = payload.expires_in;
    const openId = payload.user_id || openIdHint;

    if (!openId) {
      throw new Error(`OAuth token 响应缺少 user_id：${JSON.stringify(payload)}`);
    }

    return {
      openId,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      scope: payload.scope,
      tokenType: payload.token_type,
      expiresInSeconds,
      obtainedAtMs,
      expiresAtMs: obtainedAtMs + (expiresInSeconds * 1000)
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private applyLocalRateLimit(path: string, openId: string): void {
    this.limiter.consume(
      `openid:${openId}`,
      this.config.openIdRatePerMinute,
      60_000,
      "openID 每分钟"
    );

    if (path.includes("/import")) {
      this.limiter.consume(
        `import:${openId}`,
        this.config.importRatePerMinute,
        60_000,
        "导入接口 openID 每分钟"
      );
    }

    if (path.includes("/export")) {
      this.limiter.consume(
        `export:${openId}`,
        this.config.exportRatePerDay,
        86_400_000,
        "导出接口 openID 每天"
      );
    }

    const fileIdMatch = path.match(/\/files\/([^/]+)/);
    if (fileIdMatch?.[1] && fileIdMatch[1] !== "search") {
      this.limiter.consume(
        `fileid:${fileIdMatch[1]}`,
        this.config.fileIdRatePerMinute,
        60_000,
        "fileID 每分钟"
      );
    }
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private tryParseJson(text: string): unknown | undefined {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }
}
