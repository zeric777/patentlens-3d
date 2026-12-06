"use client";

/**
 * 浏览器端 AI 设置：只保存在本机浏览器 localStorage，
 * 随请求以请求头发给本站服务端（同源），不会发往其他地方。
 */
export type AIProviderName = "deepseek" | "anthropic";
export type PatentProviderName = "patentsview" | "serpapi";
export interface AISettings {
  provider: AIProviderName;
  key: string;
  model: string;
  /** 专利检索数据源与 Key（可选，独立于 AI） */
  patentSource: PatentProviderName;
  patentKey: string;
}

export const EMPTY_SETTINGS: AISettings = {
  provider: "deepseek",
  key: "",
  model: "",
  patentSource: "patentsview",
  patentKey: "",
};

const STORAGE_KEY = "patentlens.ai-settings.v1";
export const SETTINGS_EVENT = "patentlens:ai-settings";

export const DEFAULT_MODELS: Record<AIProviderName, string> = {
  deepseek: "deepseek-flash",
  anthropic: "claude-opus-5-5",
};

export const MODEL_SUGGESTIONS: Record<AIProviderName, string[]> = {
  deepseek: ["deepseek-flash", "deepseek-v4-pro"],
  anthropic: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
};

export function loadAISettings(): AISettings | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<AISettings>;
    if (v.provider !== "deepseek" && v.provider !== "anthropic") return null;
    const str = (x: unknown) => (typeof x === "string" ? x : "");
    return {
      provider: v.provider,
      key: str(v.key),
      model: str(v.model),
      patentSource: v.patentSource === "serpapi" ? "serpapi" : "patentsview",
      patentKey: str(v.patentKey),
    };
  } catch {
    return null;
  }
}

export function saveAISettings(s: AISettings | null) {
  if (s) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  else window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

/** 把设置转换为请求头（与 src/lib/server/ai-settings.ts 的 AI_HEADERS 一致）；AI 与专利检索各自独立 */
export function aiHeaders(s: AISettings | null = loadAISettings()): Record<string, string> {
  if (!s) return {};
  const h: Record<string, string> = {};
  if (s.key.trim()) {
    h["x-ai-provider"] = s.provider;
    h["x-ai-key"] = s.key.trim();
    if (s.model.trim()) h["x-ai-model"] = s.model.trim();
  }
  if (s.patentKey.trim()) {
    h["x-patent-source"] = s.patentSource;
    h["x-patent-key"] = s.patentKey.trim();
  }
  return h;
}

/** 设置里是否填了任何 Key（都没填则不保存） */
export const hasAnyKey = (s: AISettings) => !!(s.key.trim() || s.patentKey.trim());

export const maskKey = (k: string) => (k.length <= 8 ? "••••" : `${k.slice(0, 3)}••••${k.slice(-4)}`);
