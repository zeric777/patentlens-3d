"use client";
import type { SearchSession } from "@/lib/types";

const KEY = (id: string) => `patentlens:session:${id}`;
const mem = new Map<string, SearchSession>();

export function saveSession(s: SearchSession) {
  mem.set(s.id, s);
  try {
    sessionStorage.setItem(KEY(s.id), JSON.stringify(s));
  } catch {
    // 配额不足时去掉原图再存
    try {
      sessionStorage.setItem(KEY(s.id), JSON.stringify({ ...s, imageDataUrl: undefined }));
    } catch {
      /* 仅内存 */
    }
  }
}

export function loadSession(id: string): SearchSession | null {
  if (mem.has(id)) return mem.get(id)!;
  try {
    const raw = sessionStorage.getItem(KEY(id));
    if (raw) {
      const s = JSON.parse(raw) as SearchSession;
      mem.set(id, s);
      return s;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function newSessionId(demoId?: string) {
  const rand = Math.random().toString(36).slice(2, 8);
  return demoId ? `demo-${demoId}-${rand}` : rand + Date.now().toString(36).slice(-4);
}

/** 从会话 id 中解析 demo id（支持分享链接在新标签页中重建） */
export function demoIdFromSession(id: string) {
  const m = /^demo-(headphone|boa|stand)(?:-|$)/.exec(id);
  return m?.[1];
}
