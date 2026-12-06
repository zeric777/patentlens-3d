import "server-only";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly upstream?: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

/** 带超时与有限重试的 fetch（仅对网络错误 / 429 / 5xx 重试） */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number; upstream?: string } = {},
): Promise<Response> {
  const { timeoutMs = 15_000, retries = 1, upstream = new URL(url).host, ...rest } = init;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...rest, signal: ctrl.signal, cache: "no-store" });
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      return res;
    } catch (e) {
      lastErr = e;
      if (attempt < retries) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  const msg =
    lastErr instanceof Error && lastErr.name === "AbortError"
      ? `${upstream} 请求超时 (${timeoutMs}ms)`
      : `${upstream} 网络错误: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`;
  throw new UpstreamError(msg, undefined, upstream);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function jsonError(error: string, status = 500, detail?: string) {
  return Response.json({ error, detail }, { status });
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
