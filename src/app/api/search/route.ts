import { z } from "zod";
import { runSearch } from "@/lib/server/services";
import { readJson } from "@/lib/server/request";
import { errMsg, jsonError } from "@/lib/server/http";
import { withAI } from "@/lib/server/ai-settings";
import { ImageAnalysis } from "@/lib/types";

export const maxDuration = 120;

const Body = z.object({
  analysis: ImageAnalysis,
  demoId: z.string().optional(),
  limit: z.number().int().min(1).max(10).optional(),
});

export async function POST(req: Request) {
  const body = await readJson(req, Body, 1024 * 1024);
  if (body instanceof Response) return body;
  try {
    return Response.json(await withAI(req, () => runSearch(body)));
  } catch (e) {
    return jsonError("专利检索失败", 500, errMsg(e));
  }
}
