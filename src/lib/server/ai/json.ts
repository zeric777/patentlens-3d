import "server-only";
import { activeAI } from "../config";
import { anthropicProvider } from "./anthropic";
import { deepseekProvider } from "./deepseek";
import { AIError, extractJson, type AIProvider, type AITurn, type CallOpts } from "./core";

export function getProvider(): AIProvider {
  return activeAI().provider === "deepseek" ? deepseekProvider : anthropicProvider;
}

/**
 * 调用当前 AI Provider 并返回经 Zod 校验的 JSON。
 * 校验失败时把错误回传给模型修复（最多 repairRounds 轮），整体受 timeoutMs 约束。
 */
export async function callAIJSON<T>(opts: CallOpts<T>): Promise<T> {
  const { system, schema, timeoutMs, maxTokens = 16000, effort = "medium", repairRounds = 1 } = opts;
  const provider = getProvider();
  const turns: AITurn[] = [{ role: "user", content: opts.content }];
  const deadline = Date.now() + timeoutMs;

  for (let round = 0; round <= repairRounds; round++) {
    const remaining = deadline - Date.now();
    if (remaining <= 1000) throw new AIError("AI 请求超时", "timeout");

    const { text, truncated } = await provider.complete({ system, turns, maxTokens, effort, timeoutMs: remaining });

    let errors: string[] = [];
    try {
      const parsed = schema.safeParse(extractJson(text));
      if (parsed.success) {
        errors = opts.extraValidate?.(parsed.data) ?? [];
        if (!errors.length) return parsed.data;
      } else {
        errors = parsed.error.issues.slice(0, 25).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
      }
    } catch (e) {
      errors = [`JSON 解析失败: ${e instanceof Error ? e.message : String(e)}`];
    }
    if (truncated) {
      errors.unshift(
        text.trim()
          ? "输出被 max_tokens 截断，请输出更精简的 JSON"
          : "思考过程或输出耗尽了 max_tokens 导致正文为空，请减少思考并直接输出精简 JSON",
      );
    }

    if (round === repairRounds) {
      throw new AIError("AI 输出未通过 Schema 校验", "invalid_output", errors.join("; "));
    }
    // 追加修复轮：保留模型原输出，只追加错误说明
    turns.push({ role: "assistant", content: [{ type: "text", text: text.trim() || "{}" }] });
    turns.push({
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
