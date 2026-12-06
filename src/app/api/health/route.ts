import { connection } from "next/server";
import { activeAI, activePatents, aiEnabled, config } from "@/lib/server/config";
import { withAI } from "@/lib/server/ai-settings";

/** 运行模式探针（不返回任何密钥）；connection() 保证按请求读取环境变量而非构建时固化 */
export async function GET(req: Request) {
  await connection();
  return withAI(req, async () => {
    const live = aiEnabled();
    const ai = activeAI();
    return Response.json({
      ai: live ? "live" : "demo",
      provider: live ? ai.provider : null,
      model: live ? ai.model : null,
      aiFrom: live ? ai.from : null,
      /** 服务端环境变量里是否已配置各厂商 Key（只给布尔值） */
      serverKeys: {
        anthropic: !!config.anthropicKey,
        deepseek: !!config.deepseekKey,
        patentsview: !!config.patentsViewKey,
        serpapi: !!config.serpApiKey,
      },
      patents: activePatents().source,
      patentsFrom: activePatents().from,
      forceDemo: config.forceDemo,
    });
  });
}
