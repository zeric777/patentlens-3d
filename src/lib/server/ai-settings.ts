import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export type AIProviderName = "anthropic" | "deepseek";

/** 浏览器「设置」里填写、随每个请求发送的 AI 配置（仅作用于该请求） */
export interface AIOverride {
  provider?: AIProviderName;
  key?: string;
  model?: string;
}

/** 请求头名称（与 src/lib/client/settings.ts 保持一致） */
export const AI_HEADERS = { provider: "x-ai-provider", key: "x-ai-key", model: "x-ai-model" } as const;

const store = new AsyncLocalStorage<AIOverride>();

export const currentAIOverride = (): AIOverride => store.getStore() ?? {};

const clean = (v: string | null, max: number, re: RegExp) => {
  const s = (v ?? "").trim();
  return s && s.length <= max && re.test(s) ? s : undefined;
};

export function readAIOverride(req: Request): AIOverride {
  const p = req.headers.get(AI_HEADERS.provider);
  return {
    provider: p === "deepseek" || p === "anthropic" ? p : undefined,
    // Key / 模型名只允许可打印 ASCII，防止头注入与超长值
    key: clean(req.headers.get(AI_HEADERS.key), 300, /^[\x21-\x7e]+$/),
    model: clean(req.headers.get(AI_HEADERS.model), 100, /^[A-Za-z0-9._:/-]+$/),
  };
}

/** 在该请求的 AI 配置上下文中执行 fn（服务层通过 activeAI() 读取） */
export function withAI<T>(req: Request, fn: () => Promise<T>): Promise<T> {
  return store.run(readAIOverride(req), fn);
}
