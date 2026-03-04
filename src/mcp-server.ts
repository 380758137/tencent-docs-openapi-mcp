import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { TencentDocsClient } from "./tencent-docs-client.js";

const TOOL_NAMES = {
  platformNotice: "tdoc_platform_notice",
  authorizeUrl: "tdoc_oauth_authorize_url",
  exchangeCode: "tdoc_oauth_exchange_code",
  refreshToken: "tdoc_oauth_refresh_token",
  listTokenProfiles: "tdoc_oauth_list_profiles",
  setDefaultOpenId: "tdoc_oauth_set_default_openid",
  listFolder: "tdoc_drive_list_folder",
  createFile: "tdoc_drive_create_file",
  getFile: "tdoc_drive_get_file",
  searchFiles: "tdoc_drive_search"
} as const;

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export class TencentDocsMcpServer {
  private readonly client: TencentDocsClient;

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  constructor(client: TencentDocsClient) {
    this.client = client;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  async start(): Promise<void> {
    const server = new Server(
      {
        name: "tencent-docs-openapi-mcp",
        version: "0.1.0"
      },
      {
        capabilities: {
          tools: {}
        }
      }
    );

    server.setRequestHandler(ListToolsRequestSchema, async () => {
      return { tools: this.buildTools() };
    });

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const toolName = request.params.name;
      const args = (request.params.arguments || {}) as Record<string, unknown>;

      switch (toolName) {
        case TOOL_NAMES.platformNotice:
          return this.textResult(this.handlePlatformNotice());
        case TOOL_NAMES.authorizeUrl:
          return this.textResult(await this.handleAuthorizeUrl(args));
        case TOOL_NAMES.exchangeCode:
          return this.textResult(await this.handleExchangeCode(args));
        case TOOL_NAMES.refreshToken:
          return this.textResult(await this.handleRefreshToken(args));
        case TOOL_NAMES.listTokenProfiles:
          return this.textResult(await this.handleListTokenProfiles());
        case TOOL_NAMES.setDefaultOpenId:
          return this.textResult(await this.handleSetDefaultOpenId(args));
        case TOOL_NAMES.listFolder:
          return this.textResult(await this.handleListFolder(args));
        case TOOL_NAMES.createFile:
          return this.textResult(await this.handleCreateFile(args));
        case TOOL_NAMES.getFile:
          return this.textResult(await this.handleGetFile(args));
        case TOOL_NAMES.searchFiles:
          return this.textResult(await this.handleSearchFiles(args));
        default:
          throw new Error(`未知工具：${toolName}`);
      }
    });

    const transport = new StdioServerTransport();
    await server.connect(transport);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private buildTools(): Array<Record<string, unknown>> {
    return [
      {
        name: TOOL_NAMES.platformNotice,
        description: "查看腾讯文档 OpenAPI / MCP 官方使用限制与合规建议",
        inputSchema: {
          type: "object",
          properties: {}
        }
      },
      {
        name: TOOL_NAMES.authorizeUrl,
        description: "生成腾讯文档 OAuth 授权 URL（用户浏览器打开后拿 code）",
        inputSchema: {
          type: "object",
          properties: {
            state: { type: "string", description: "可选，防 CSRF 的 state" },
            scope: { type: "string", description: "可选，覆盖默认 scope" },
            redirectUri: { type: "string", description: "可选，覆盖默认 redirect_uri" }
          }
        }
      },
      {
        name: TOOL_NAMES.exchangeCode,
        description: "使用 OAuth code 换取 access_token，并落盘保存",
        inputSchema: {
          type: "object",
          properties: {
            code: { type: "string", description: "OAuth 回调中的 code" },
            redirectUri: { type: "string", description: "可选，覆盖默认 redirect_uri" },
            makeDefault: { type: "boolean", description: "可选，是否设为默认 openId" }
          },
          required: ["code"]
        }
      },
      {
        name: TOOL_NAMES.refreshToken,
        description: "刷新 access_token（支持按 openId 或直接传 refreshToken）",
        inputSchema: {
          type: "object",
          properties: {
            openId: { type: "string", description: "可选，指定 openId" },
            refreshToken: { type: "string", description: "可选，直接传 refresh_token" },
            makeDefault: { type: "boolean", description: "可选，是否设为默认 openId" }
          }
        }
      },
      {
        name: TOOL_NAMES.listTokenProfiles,
        description: "查看本地已保存 token 的 openId 和过期时间",
        inputSchema: {
          type: "object",
          properties: {}
        }
      },
      {
        name: TOOL_NAMES.setDefaultOpenId,
        description: "切换默认 openId",
        inputSchema: {
          type: "object",
          properties: {
            openId: { type: "string", description: "目标 openId" }
          },
          required: ["openId"]
        }
      },
      {
        name: TOOL_NAMES.listFolder,
        description: "列出目录内文件（官方：GET /openapi/drive/v2/files）",
        inputSchema: {
          type: "object",
          properties: {
            folderID: { type: "string", description: "目录 ID，不传则查根目录" },
            sortType: { type: "string", description: "排序字段" },
            asc: { type: "boolean", description: "是否升序" },
            start: { type: "number", description: "分页起始偏移" },
            limit: { type: "number", description: "分页大小" },
            openId: { type: "string", description: "可选，指定使用的 openId" }
          }
        }
      },
      {
        name: TOOL_NAMES.createFile,
        description: "新建文件（官方：POST /openapi/drive/v2/files）",
        inputSchema: {
          type: "object",
          properties: {
            title: { type: "string", description: "文件标题" },
            type: {
              type: "string",
              description: "文件类型：sheet | doc | slide | smartsheet | form | mindmap | pdf | collect | folder"
            },
            folderID: { type: "string", description: "目录 ID" },
            templateID: { type: "string", description: "模板 ID" },
            templateVersion: { type: "string", description: "模板版本" },
            openId: { type: "string", description: "可选，指定使用的 openId" }
          },
          required: ["title", "type"]
        }
      },
      {
        name: TOOL_NAMES.getFile,
        description: "查询文档元信息（官方：GET /openapi/drive/v2/files/{fileID}）",
        inputSchema: {
          type: "object",
          properties: {
            fileID: { type: "string", description: "文件 ID" },
            openId: { type: "string", description: "可选，指定使用的 openId" }
          },
          required: ["fileID"]
        }
      },
      {
        name: TOOL_NAMES.searchFiles,
        description: "搜索文件（官方：GET /openapi/drive/v2/files/search）",
        inputSchema: {
          type: "object",
          properties: {
            searchKey: { type: "string", description: "搜索关键字" },
            searchType: { type: "string", description: "搜索类型" },
            sortType: { type: "string", description: "排序字段" },
            asc: { type: "boolean", description: "是否升序" },
            start: { type: "number", description: "分页起始偏移" },
            limit: { type: "number", description: "分页大小" },
            openId: { type: "string", description: "可选，指定使用的 openId" }
          },
          required: ["searchKey"]
        }
      }
    ];
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private handlePlatformNotice(): unknown {
    return {
      checkedAt: "2026-03-04",
      summary: [
        "腾讯文档官方 MCP 需要超级会员/Plus 才可使用 MCP token。",
        "腾讯文档 OpenAPI 路线不等于官方 MCP 会员路线，但需要遵守开放平台条款与授权规范。",
        "OpenAPI 有频率限制：openID/fileID/导入/导出维度。",
        "建议采用 BYOK：每个使用者自备 client_id/client_secret 并独立授权，不做公共代持 token。"
      ],
      sources: [
        "https://docs.qq.com/open/document/mcp/",
        "https://docs.qq.com/open/document/app/openapi/v2/",
        "https://docs.qq.com/open/document/app/openapi/v2/frequency_control.html"
      ]
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleAuthorizeUrl(args: Record<string, unknown>): Promise<unknown> {
    const state = this.optionalString(args, "state");
    const scope = this.optionalString(args, "scope");
    const redirectUri = this.optionalString(args, "redirectUri");

    return {
      authorizeUrl: this.client.buildAuthorizeUrl(state, scope, redirectUri)
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleExchangeCode(args: Record<string, unknown>): Promise<unknown> {
    const code = this.requiredString(args, "code");
    const redirectUri = this.optionalString(args, "redirectUri");
    const makeDefault = this.optionalBoolean(args, "makeDefault") ?? true;

    const record = await this.client.exchangeCode(code, redirectUri, makeDefault);
    return this.toProfile(record);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleRefreshToken(args: Record<string, unknown>): Promise<unknown> {
    const openId = this.optionalString(args, "openId");
    const refreshToken = this.optionalString(args, "refreshToken");
    const makeDefault = this.optionalBoolean(args, "makeDefault") ?? false;

    const record = refreshToken
      ? await this.client.refreshByRefreshToken(refreshToken, openId, makeDefault)
      : await this.client.refreshByOpenId(openId, makeDefault);

    return this.toProfile(record);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleListTokenProfiles(): Promise<unknown> {
    const list = await this.client.listTokenProfiles();
    return {
      profiles: list.map((item) => ({
        openId: item.openId,
        scope: item.scope,
        obtainedAt: new Date(item.obtainedAtMs).toISOString(),
        expiresAt: new Date(item.expiresAtMs).toISOString()
      }))
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleSetDefaultOpenId(args: Record<string, unknown>): Promise<unknown> {
    const openId = this.requiredString(args, "openId");
    await this.client.setDefaultOpenId(openId);

    return {
      ok: true,
      defaultOpenId: openId
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleListFolder(args: Record<string, unknown>): Promise<unknown> {
    const envelope = await this.client.callOpenApi<unknown>({
      method: "GET",
      path: "/openapi/drive/v2/files",
      openId: this.optionalString(args, "openId"),
      query: {
        folderID: this.optionalString(args, "folderID"),
        sortType: this.optionalString(args, "sortType"),
        asc: this.optionalBoolean(args, "asc"),
        start: this.optionalNumber(args, "start"),
        limit: this.optionalNumber(args, "limit")
      }
    });

    return envelope;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleCreateFile(args: Record<string, unknown>): Promise<unknown> {
    const envelope = await this.client.callOpenApi<unknown>({
      method: "POST",
      path: "/openapi/drive/v2/files",
      openId: this.optionalString(args, "openId"),
      form: {
        title: this.requiredString(args, "title"),
        type: this.requiredString(args, "type"),
        folderID: this.optionalString(args, "folderID"),
        templateID: this.optionalString(args, "templateID"),
        templateVersion: this.optionalString(args, "templateVersion")
      }
    });

    return envelope;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleGetFile(args: Record<string, unknown>): Promise<unknown> {
    const fileId = this.requiredString(args, "fileID");
    const envelope = await this.client.callOpenApi<unknown>({
      method: "GET",
      path: `/openapi/drive/v2/files/${encodeURIComponent(fileId)}`,
      openId: this.optionalString(args, "openId")
    });

    return envelope;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private async handleSearchFiles(args: Record<string, unknown>): Promise<unknown> {
    const envelope = await this.client.callOpenApi<unknown>({
      method: "GET",
      path: "/openapi/drive/v2/files/search",
      openId: this.optionalString(args, "openId"),
      query: {
        searchKey: this.requiredString(args, "searchKey"),
        searchType: this.optionalString(args, "searchType"),
        sortType: this.optionalString(args, "sortType"),
        asc: this.optionalBoolean(args, "asc"),
        start: this.optionalNumber(args, "start"),
        limit: this.optionalNumber(args, "limit")
      }
    });

    return envelope;
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private textResult(payload: unknown): { content: Array<{ type: "text"; text: string }> } {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(payload, null, 2)
        }
      ]
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private toProfile(record: {
    openId: string;
    scope?: string;
    obtainedAtMs: number;
    expiresAtMs: number;
  }): unknown {
    return {
      openId: record.openId,
      scope: record.scope,
      obtainedAt: new Date(record.obtainedAtMs).toISOString(),
      expiresAt: new Date(record.expiresAtMs).toISOString()
    };
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private requiredString(args: Record<string, unknown>, key: string): string {
    const value = args[key];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`参数 ${key} 必填且必须为非空字符串`);
    }

    return value.trim();
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private optionalString(args: Record<string, unknown>, key: string): string | undefined {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      return undefined;
    }

    if (typeof value !== "string") {
      throw new Error(`参数 ${key} 必须为字符串`);
    }

    return value.trim();
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private optionalNumber(args: Record<string, unknown>, key: string): number | undefined {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      return undefined;
    }

    if (typeof value === "number") {
      return value;
    }

    if (typeof value === "string") {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) {
        throw new Error(`参数 ${key} 不是合法数字`);
      }
      return parsed;
    }

    throw new Error(`参数 ${key} 必须为数字`);
  }

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  private optionalBoolean(args: Record<string, unknown>, key: string): boolean | undefined {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      return undefined;
    }

    if (typeof value === "boolean") {
      return value;
    }

    if (typeof value === "string") {
      if (value.toLowerCase() === "true") {
        return true;
      }
      if (value.toLowerCase() === "false") {
        return false;
      }
    }

    throw new Error(`参数 ${key} 必须为布尔值`);
  }
}
