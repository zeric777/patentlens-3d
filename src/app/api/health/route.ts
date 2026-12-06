import { connection } from "next/server";
import { aiEnabled, aiModel, config, patentSource } from "@/lib/server/config";

/** 运行模式探针（不泄露任何密钥）；connection() 保证按请求读取环境变量而非构建时固化 */
export async function GET() {
  await connection();
  return Response.json({
    ai: aiEnabled() ? "live" : "demo",
    provider: aiEnabled() ? config.aiProvider : null,
    model: aiEnabled() ? aiModel() : null,
    patents: patentSource(),
    forceDemo: config.forceDemo,
  });
}
