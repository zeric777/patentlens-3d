import "server-only";
import type { z } from "zod";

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

/** 与具体厂商无关的消息内容块；各 Provider 自行转换为自家格式 */
export type AIContent = { type: "text"; text: string } | { type: "image"; dataUrl: string };
export interface AITurn {
  role: "user" | "assistant";
  content: AIContent[];
}

export type Effort = "none" | "low" | "medium" | "high" | "max";

export interface CompletionRequest {
  system: string;
  turns: AITurn[];
  maxTokens: number;
  effort: Effort;
  timeoutMs: number;
}

export interface CompletionResult {
  text: string;
  /** 输出因 max_tokens 被截断 */
  truncated: boolean;
}

export interface AIProvider {
  name: "anthropic" | "deepseek";
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

const DATA_URL = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/;

export function parseImageDataUrl(dataUrl: string) {
  const m = DATA_URL.exec(dataUrl);
  if (!m) throw new AIError("图片格式不支持（需 png/jpeg/webp/gif 的 data URL）", "invalid_output");
  return { mediaType: m[1] as "image/png" | "image/jpeg" | "image/webp" | "image/gif", data: m[3] };
}

export function imageBlock(dataUrl: string): AIContent {
  parseImageDataUrl(dataUrl);
  return { type: "image", dataUrl };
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

export interface CallOpts<T> {
  system: string;
  content: AIContent[];
  schema: z.ZodType<T>;
  /** 结构之外的额外校验，返回错误列表 */
  extraValidate?: (v: T) => string[];
  timeoutMs: number;
  maxTokens?: number;
  effort?: Effort;
  /** 校验失败时让模型自我修复的轮数 */
  repairRounds?: number;
}
