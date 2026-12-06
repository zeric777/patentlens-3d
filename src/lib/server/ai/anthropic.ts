import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { activeAI } from "../config";
import { AIError, parseImageDataUrl, type AIContent, type AIProvider } from "./core";

/** 按 Key 复用客户端（浏览器设置里的 Key 与环境变量 Key 可能不同） */
const clients = new Map<string, Anthropic>();
function getClient(apiKey: string) {
  let c = clients.get(apiKey);
  if (!c) {
    if (clients.size >= 20) clients.clear();
    c = new Anthropic({ apiKey, maxRetries: 2 });
    clients.set(apiKey, c);
  }
  return c;
}

/**
 * 服务端 refusal 回退（fallbacks: "default"）只对部分模型可用；
 * Haiku 等不支持的模型带上该参数会直接 400，因此按模型开启。
 */
const supportsServerFallback = (model: string) => /^claude-(opus|sonnet|fable)/.test(model);

function toBlock(c: AIContent): Anthropic.Beta.Messages.BetaContentBlockParam {
  if (c.type === "text") return { type: "text", text: c.text };
  const { mediaType, data } = parseImageDataUrl(c.dataUrl);
  return { type: "image", source: { type: "base64", media_type: mediaType, data } };
}

/**
 * Claude：流式请求（避免长输出触发 HTTP 超时），finalMessage() 取完整结果；
 * 自适应思考 + effort 控制思考深度。
 */
export const anthropicProvider: AIProvider = {
  name: "anthropic",
  async complete({ system, turns, maxTokens, effort, timeoutMs }) {
    const ai = activeAI();
    const model = ai.model;
    const fallback = supportsServerFallback(model);
    let msg: Anthropic.Beta.Messages.BetaMessage;
    try {
      const stream = getClient(ai.key).beta.messages.stream(
        {
          model,
          max_tokens: maxTokens,
          system,
          messages: turns.map((t) => ({ role: t.role, content: t.content.map(toBlock) })),
          ...(effort === "none" ? {} : { thinking: { type: "adaptive" }, output_config: { effort } }),
          ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
        },
        { timeout: timeoutMs },
      );
      msg = await stream.finalMessage();
    } catch (e) {
      throw mapError(e);
    }
    if (msg.stop_reason === "refusal") {
      throw new AIError("模型拒绝了该请求", "refusal", msg.stop_details?.explanation ?? undefined);
    }
    const text = msg.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    return { text, truncated: msg.stop_reason === "max_tokens" };
  },
};

function mapError(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new AIError("AI 请求超时", "timeout");
  if (e instanceof Anthropic.RateLimitError) return new AIError("AI 接口限流，请稍后再试", "rate_limit");
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new AIError("Anthropic API Key 无效或无权限", "auth");
  if (e instanceof Anthropic.APIConnectionError) return new AIError("无法连接 Anthropic API", "network", e.message);
  if (e instanceof Anthropic.APIError) return new AIError(`Anthropic API 错误 (${e.status})`, "api", e.message);
  if (e instanceof Error && e.name === "AbortError") return new AIError("AI 请求超时", "timeout");
  return new AIError("AI 调用失败", "api", e instanceof Error ? e.message : String(e));
}
