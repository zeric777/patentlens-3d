"use client";
import { aiHeaders } from "./settings";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail?: string,
  ) {
    super(message);
  }
}

/** 带超时的 JSON 请求；统一错误结构 */
export async function api<T>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 150_000, ...rest } = init;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  rest.signal?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(url, {
      ...rest,
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", ...aiHeaders(), ...(rest.headers ?? {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiClientError(data.error ?? `请求失败 (${res.status})`, res.status, data.detail);
    return data as T;
  } catch (e) {
    if (e instanceof ApiClientError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") throw new ApiClientError("请求超时或已取消", 0);
    throw new ApiClientError("网络错误，请检查服务是否运行", 0, e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
    rest.signal?.removeEventListener("abort", onAbort);
  }
}

export const postJson = <T,>(url: string, body: unknown, timeoutMs?: number) =>
  api<T>(url, { method: "POST", body: JSON.stringify(body), timeoutMs });
