import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { config } from "../config";

let client: Anthropic | null = null;
function getClient() {
  if (!client) {
    client = new Anthropic({ apiKey: config.anthropicKey, maxRetries: 2 });
  }
  return client;
}

export class AIError extends Error {
  constructor(
    message: string,
    public readonly kind: "timeout" | "rate_limit" | "auth" | "refusal" | "invalid_output" | "api" | "network",
    public readonly detail?: string,
  ) {
    super(message);
    this.name = "AIError";
  }
}

export type ContentBlock = Anthropic.Beta.Messages.BetaContentBlockParam;

export function imageBlock(dataUrl: string): ContentBlock {
  const m = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(dataUrl);
  if (!m) throw new AIError("图片格式不支持（需 png/jpeg/webp/gif 的 data URL）", "invalid_output");
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: m[1] as "image/png" | "image/jpeg" | "image/webp" | "image/gif",
      data: m[3],
    },
  };
}

/** 从模型文本中提取第一个 JSON 对象（容忍 ```json 包裹） */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("模型输出中没有 JSON 对象");
  return JSON.parse(body.slice(start, end + 1));
}

interface CallOpts<T> {
  system: string;
  content: ContentBlock[];
  schema: z.ZodType<T>;
  /** 结构之外的额外校验，返回错误列表 */
  extraValidate?: (v: T) => string[];
  timeoutMs: number;
  maxTokens?: number;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** 校验失败时让模型自我修复的轮数 */
  repairRounds?: number;
}

/**
 * 调用 Claude 并返回经 Zod 校验的 JSON。
 * - 流式请求（避免长输出触发 HTTP 超时），finalMessage() 取完整结果
 * - 启用服务端 refusal 回退（fallbacks: "default"）
 * - 校验失败时把错误回传给模型修复（最多 repairRounds 轮）
 */
export async function callClaudeJSON<T>(opts: CallOpts<T>): Promise<T> {
  const { system, schema, timeoutMs, maxTokens = 16000, effort = "medium", repairRounds = 1 } = opts;
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: opts.content },
  ];
  const deadline = Date.now() + timeoutMs;

  for (let round = 0; round <= repairRounds; round++) {
    const remaining = deadline - Date.now();
    if (remaining <= 1000) throw new AIError("AI 请求超时", "timeout");

    let msg: Anthropic.Beta.Messages.BetaMessage;
    try {
      const stream = getClient().beta.messages.stream(
        {
          model: config.anthropicModel,
          max_tokens: maxTokens,
          system,
          messages,
          thinking: { type: "adaptive" },
          output_config: { effort },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { timeout: remaining },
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

    let errors: string[] = [];
    try {
      const parsed = schema.safeParse(extractJson(text));
      if (parsed.success) {
        errors = opts.extraValidate?.(parsed.data) ?? [];
        if (!errors.length) return parsed.data;
      } else {
        errors = parsed.error.issues
          .slice(0, 25)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
      }
    } catch (e) {
      errors = [`JSON 解析失败: ${e instanceof Error ? e.message : String(e)}`];
    }
    if (msg.stop_reason === "max_tokens") errors.unshift("输出被 max_tokens 截断，请输出更精简的 JSON");

    if (round === repairRounds) {
      throw new AIError("AI 输出未通过 Schema 校验", "invalid_output", errors.join("; "));
    }
    // 追加修复轮：保留模型原输出，只追加错误说明
    messages.push({ role: "assistant", content: msg.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    messages.push({
      role: "user",
      content: [
        {
          type: "text",
          text: `你的 JSON 未通过校验，错误如下：\n${errors.map((e) => `- ${e}`).join("\n")}\n请修正后重新输出完整 JSON（只输出 JSON）。`,
        },
      ],
    });
  }
  throw new AIError("unreachable", "api");
}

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
