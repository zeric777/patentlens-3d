import { connection } from "next/server";
import { getPatent } from "@/lib/server/services";
import { errMsg, jsonError } from "@/lib/server/http";
import { withAI } from "@/lib/server/ai-settings";
import { parsePatentNumber } from "@/lib/patent-number";

export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  await connection();
  const { number } = await params;
  if (!parsePatentNumber(number)) return jsonError("专利号格式不正确", 400, "示例：US6724906B2");
  try {
    // ?enrich=1 时附带 AI 中文解读（较慢，由前端在显示英文原文后单独请求）
    const enrich = new URL(req.url).searchParams.get("enrich") === "1";
    const { patent, warnings } = await withAI(req, () => getPatent(number, { enrich }));
    if (!patent) return Response.json({ error: "未找到该专利", detail: warnings.join("；"), warnings }, { status: 404 });
    return Response.json({ patent, warnings });
  } catch (e) {
    return jsonError("获取专利失败", 500, errMsg(e));
  }
}
