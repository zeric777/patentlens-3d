import { z } from "zod";
import { runAnalyze } from "@/lib/server/services";
import { readJson } from "@/lib/server/request";
import { errMsg, jsonError } from "@/lib/server/http";
import { withAI } from "@/lib/server/ai-settings";

export const maxDuration = 120;

const Body = z
  .object({
    imageDataUrl: z.string().startsWith("data:image/").optional(),
    focusText: z.string().max(500).optional(),
    demoId: z.string().optional(),
  })
  .refine((b) => b.imageDataUrl || b.demoId, "需要上传图片或选择示例");

export async function POST(req: Request) {
  const body = await readJson(req, Body);
  if (body instanceof Response) return body;
  try {
    return Response.json(await withAI(req, () => runAnalyze(body)));
  } catch (e) {
    return jsonError("图像解析失败", 500, errMsg(e));
  }
}
