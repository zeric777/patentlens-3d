import { z } from "zod";
import { activeAI, config } from "@/lib/server/config";
import { withAI } from "@/lib/server/ai-settings";
import { callAIJSON } from "@/lib/server/ai/json";
import { AIError } from "@/lib/server/ai/core";
import { errMsg } from "@/lib/server/http";

export const maxDuration = 60;

/** POST /api/ai/test —— 用当前请求的 AI 配置（设置面板 / 环境变量）做一次极小的调用，验证 Key 与模型可用 */
export async function POST(req: Request) {
  return withAI(req, async () => {
    const ai = activeAI();
    if (!ai.key) {
      return Response.json({ ok: false, error: "未填写 API Key" }, { status: 400 });
    }
    if (config.forceDemo) {
      return Response.json({ ok: false, error: "服务端设置了 DEMO_MODE，AI 调用被强制关闭" }, { status: 400 });
    }
    const t0 = Date.now();
    try {
      await callAIJSON({
        system: '你是连通性测试。只输出 JSON：{"ok": true}',
        content: [{ type: "text", text: '请输出 JSON：{"ok": true}' }],
        schema: z.object({ ok: z.boolean() }),
        timeoutMs: 30_000,
        maxTokens: 256,
        effort: "none",
        repairRounds: 0,
      });
      return Response.json({
        ok: true,
        provider: ai.provider,
        model: ai.model,
        visionModel: ai.visionModel,
        from: ai.from,
        ms: Date.now() - t0,
      });
    } catch (e) {
      const status = e instanceof AIError && e.kind === "auth" ? 401 : 502;
      return Response.json(
        {
          ok: false,
          provider: ai.provider,
          model: ai.model,
          error: e instanceof AIError ? e.message : "调用失败",
          detail: e instanceof AIError ? e.detail?.slice(0, 300) : errMsg(e),
        },
        { status },
      );
    }
  });
}
