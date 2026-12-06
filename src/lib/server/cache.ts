import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "./config";

/**
 * 两级缓存：进程内 LRU（快）+ 本地 JSON 文件（重启后仍在）。
 * 文件写入失败（如只读文件系统的 Serverless 环境）时静默降级为纯内存。
 */
export class TwoLevelCache<T> {
  private mem = new Map<string, { v: T; at: number }>();
  constructor(
    private namespace: string,
    private maxEntries = 200,
    private ttlMs = 7 * 24 * 3600 * 1000,
  ) {}

  private file(key: string) {
    const safe = key.replace(/[^a-zA-Z0-9_-]/g, "_");
    return path.join(process.cwd(), config.sceneCacheDir, this.namespace, `${safe}.json`);
  }

  async get(key: string): Promise<T | undefined> {
    const hit = this.mem.get(key);
    if (hit && Date.now() - hit.at < this.ttlMs) {
      this.mem.delete(key);
      this.mem.set(key, hit);
      return hit.v;
    }
    try {
      const raw = await fs.readFile(this.file(key), "utf8");
      const { v, at } = JSON.parse(raw) as { v: T; at: number };
      if (Date.now() - at < this.ttlMs) {
        this.setMem(key, v, at);
        return v;
      }
    } catch {
      /* miss */
    }
    return undefined;
  }

  async set(key: string, v: T) {
    const at = Date.now();
    this.setMem(key, v, at);
    try {
      const f = this.file(key);
      await fs.mkdir(path.dirname(f), { recursive: true });
      await fs.writeFile(f, JSON.stringify({ v, at }), "utf8");
    } catch {
      /* 只读环境：仅内存 */
    }
  }

  private setMem(key: string, v: T, at: number) {
    this.mem.set(key, { v, at });
    while (this.mem.size > this.maxEntries) {
      const first = this.mem.keys().next().value;
      if (first === undefined) break;
      this.mem.delete(first);
    }
  }
}

/** 同一 key 的并发请求合并为一次（避免重复触发昂贵的 LLM 生成） */
const inflight = new Map<string, Promise<unknown>>();
export function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
