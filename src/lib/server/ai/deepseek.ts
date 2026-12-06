import "server-only";
import { activeAI, config } from "../config";
import { AIError, type AIContent, type AIProvider, type Effort } from "./core";

/**
 * DeepSeek（OpenAI 兼容 Chat Completions，https://api-docs.deepseek.com）
 * - 图片：deepseek-flash 支持 image_url 内容块（base64 data URL）；含图片的请求自动改用 DEEPSEEK_VISION_MODEL
 * - JSON：response_format json_object（提示词中已包含 "JSON" 字样，符合其要求）；非法 JSON 时官方返回空白内容，交给上层修复轮
 * - 思考模式：thinking.type=enabled + reasoning_effort（low/high/max）
 * - 流式读取 SSE，避免长输出（3D 场景 JSON）被 HTTP 层超时截断
 */
const EFFORT: Record<Exclude<Effort, "none">, "low" | "high" | "max"> = {
  low: "low",
  medium: "low",
  high: "high",
  max: "max",
};

type OAIPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

function toParts(content: AIContent[]): OAIPart[] {
  return content.map((c) => (c.type === "text" ? { type: "text", text: c.text } : { type: "image_url", image_url: { url: c.dataUrl } }));
}

export const deepseekProvider: AIProvider = {
  name: "deepseek",
  async complete({ system, turns, maxTokens, effort, timeoutMs }) {
    const hasImage = turns.some((t) => t.content.some((c) => c.type === "image"));
    const ai = activeAI();
    const model = hasImage ? ai.visionModel : ai.model;
    const messages = [
      { role: "system", content: system },
      ...turns.map((t) =>
        t.role === "assistant"
          ? // 图片只允许出现在 user/system/tool 消息；assistant 只回传文本
            { role: "assistant", content: t.content.map((c) => (c.type === "text" ? c.text : "")).join("\n") }
          : { role: "user", content: toParts(t.content) },
      ),
    ];

    const thinkingBody =
      effort === "none"
        ? { thinking: { type: "disabled" } }
        : { thinking: { type: "enabled" }, reasoning_effort: EFFORT[effort] };

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      let res: Response;
      try {
        res = await fetch(`${config.deepseekBaseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${ai.key}` },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: maxTokens,
            stream: true,
            response_format: { type: "json_object" },
            ...thinkingBody,
          }),
          signal: ctrl.signal,
          cache: "no-store",
        });
      } catch (e) {
        throw mapNetworkError(e);
      }
      if (!res.ok) throw await mapHttpError(res);
      if (!res.body) throw new AIError("DeepSeek 返回空响应", "api");

      let text = "";
      let finish: string | null = null;
      let buf = "";
      const decoder = new TextDecoder();
      const reader = res.body.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            let chunk: { choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]; error?: { message?: string } };
            try {
              chunk = JSON.parse(data);
            } catch {
              continue;
            }
            if (chunk.error) throw new AIError("DeepSeek 流式输出中断", "api", chunk.error.message);
            const choice = chunk.choices?.[0];
            if (choice?.delta?.content) text += choice.delta.content;
            if (choice?.finish_reason) finish = choice.finish_reason;
          }
        }
      } catch (e) {
        throw mapNetworkError(e);
      }
      if (finish === "content_filter") throw new AIError("模型拒绝了该请求（内容过滤）", "refusal");
      return { text, truncated: finish === "length" };
    } finally {
      clearTimeout(timer);
    }
  },
};

function mapNetworkError(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof Error && e.name === "AbortError") return new AIError("AI 请求超时", "timeout");
  return new AIError("无法连接 DeepSeek API", "network", e instanceof Error ? e.message : String(e));
}

async function mapHttpError(res: Response): Promise<AIError> {
  let detail = "";
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? "";
  } catch {
    /* 非 JSON 错误体 */
  }
  switch (res.status) {
    case 401:
    case 403:
      return new AIError("DeepSeek API Key 无效或无权限", "auth", detail);
    case 402:
      return new AIError("DeepSeek 账户余额不足", "api", detail);
    case 429:
      return new AIError("AI 接口限流，请稍后再试", "rate_limit", detail);
    default:
      return new AIError(`DeepSeek API 错误 (${res.status})`, "api", detail);
  }
}
