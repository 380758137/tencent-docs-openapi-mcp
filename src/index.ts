import { loadConfig } from "./config.js";
import { TencentDocsMcpServer } from "./mcp-server.js";
import { SlidingWindowRateLimiter } from "./rate-limiter.js";
import { TencentDocsClient } from "./tencent-docs-client.js";
import { TokenStore } from "./token-store.js";

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const tokenStore = new TokenStore(config.tokenStorePath);
  const limiter = new SlidingWindowRateLimiter();
  const client = new TencentDocsClient(config, tokenStore, limiter);
  const server = new TencentDocsMcpServer(client);

  await server.start();
}

/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
