import { z } from "zod";
import { runCompare } from "@/lib/server/services";
import { readJson } from "@/lib/server/request";
import { errMsg, jsonError } from "@/lib/server/http";
import { withAI } from "@/lib/server/ai-settings";
import { ImageAnalysis } from "@/lib/types";

export const maxDuration = 120;

const Body = z.object({
  number: z.string().min(4),
  analysis: ImageAnalysis.optional(),
  imageDataUrl: z.string().startsWith("data:image/").optional(),
  demoId: z.string().optional(),
});

export async function POST(req: Request) {
  const body = await readJson(req, Body);
  if (body instanceof Response) return body;
  try {
    const r = await withAI(req, () => runCompare(body));
    if (!r.comparison) return jsonError("未找到该专利", 404, r.warnings.join("；"));
    return Response.json(r);
  } catch (e) {
    return jsonError("结构对比失败", 500, errMsg(e));
  }
}
