/**
 * 作者：liusheng
 * 时间：2026-03-04 12:48:36 +0800
 */
export class SlidingWindowRateLimiter {
  private readonly events: Map<string, number[]> = new Map();

  /**
   * 作者：liusheng
   * 时间：2026-03-04 12:48:36 +0800
   */
  consume(key: string, limit: number, windowMs: number, hint?: string): void {
    const now = Date.now();
    const windowStart = now - windowMs;
    const queue = this.events.get(key) || [];

    while (queue.length > 0 && queue[0] < windowStart) {
      queue.shift();
    }

    if (queue.length >= limit) {
      const nextAvailableMs = (queue[0] + windowMs) - now;
      const waitSeconds = Math.max(1, Math.ceil(nextAvailableMs / 1000));
      const suffix = hint ? `（${hint}）` : "";
      throw new Error(
        `本地限流触发${suffix}：key=${key}，窗口=${Math.floor(windowMs / 1000)}秒，限制=${limit}，请约 ${waitSeconds} 秒后重试`
      );
    }

    queue.push(now);
    this.events.set(key, queue);
  }
}
